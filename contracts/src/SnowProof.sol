// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// Primus attestation layout, field for field. `reponseResolve` is Primus's own spelling.
struct AttNetworkRequest {
    string url;
    string header;
    string method;
    string body;
}

struct AttNetworkResponseResolve {
    string keyName;
    string parseType;
    string parsePath;
}

struct Attestor {
    address attestorAddr;
    string url;
}

struct Attestation {
    address recipient;
    AttNetworkRequest request;
    AttNetworkResponseResolve[] reponseResolve;
    string data;
    string attConditions;
    uint64 timestamp; // milliseconds
    string additionParams;
    Attestor[] attestors;
    bytes[] signatures;
}

/// Checks Primus attestations of one public read: the weather report an airport filed at a given
/// minute, from the U.S. Aviation Weather Center.
///
///   GET https://aviationweather.gov/api/data/metar?ids=RJCC&format=json&date=20261225_1130
///   -> [{"rawOb":"METAR RJCC 251130Z 34013KT 1000 -SN FEW004 M04/M05 Q1001", ...}]
///
/// Asked for a minute with no report, the service answers with the last one before it. So the report
/// must also carry the same station, day, hour and minute itself.
///
/// The signed hash packs its fields with no separators, so every field is pinned exactly:
/// otherwise bytes could move from one field into the next and still hash the same.
library SnowProof {
    error SignatureCount();
    error BadSignature();
    error WrongAttestor();
    error WrongRequest();
    error WrongResolves();
    error WrongConditions();
    error WrongParams();
    error BadData();
    error WrongReport();
    error StaleReport();

    string internal constant BASE = "https://aviationweather.gov/api/data/metar?ids=";
    string internal constant PARAMS = '{"algorithmType":"proxytls"}';
    string internal constant CONDITIONS = '[{"op":"REVEAL_STRING","field":"$[0].rawOb","reveal_id":"raw"}]';
    bytes internal constant OPEN = '{"raw":"';
    /// A report names its day of the month but not the month, so an old one could pass for a new one.
    /// Proving within 20 days of the report rules that out.
    uint256 internal constant MAX_AGE = 20 days;
    // secp256k1 order / 2: higher s values are the malleable twin of a valid signature.
    uint256 private constant HALF_N = 0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0;

    // ---- signature ------------------------------------------------------------------------

    /// Primus's attestation hash (see PrimusZKTLS.encodeAttestation).
    function hash(Attestation calldata a) internal pure returns (bytes32) {
        AttNetworkRequest calldata q = a.request;
        bytes memory resolves;
        for (uint256 i; i < a.reponseResolve.length; ++i) {
            AttNetworkResponseResolve calldata r = a.reponseResolve[i];
            resolves = bytes.concat(resolves, bytes(r.keyName), bytes(r.parseType), bytes(r.parsePath));
        }
        return keccak256(
            abi.encodePacked(
                a.recipient,
                keccak256(abi.encodePacked(q.url, q.header, q.method, q.body)),
                keccak256(resolves),
                a.data,
                a.attConditions,
                a.timestamp,
                a.additionParams
            )
        );
    }

    /// The signer of `digest`, refusing malformed and malleable signatures.
    function recover(bytes32 digest, bytes calldata sig) internal pure returns (address signer) {
        if (sig.length != 65) revert BadSignature();
        bytes32 r = bytes32(sig[0:32]);
        bytes32 s = bytes32(sig[32:64]);
        uint8 v = uint8(sig[64]);
        if (v < 27) v += 27;
        if ((v != 27 && v != 28) || uint256(s) > HALF_N) revert BadSignature();
        signer = ecrecover(digest, v, r, s);
        if (signer == address(0)) revert BadSignature();
    }

    // ---- the read ---------------------------------------------------------------------------

    /// True if `station` reported falling snow in its report of `at` (unix seconds, a whole minute).
    /// Reverts unless `a` is Primus's proof of exactly that report.
    function verifySnow(Attestation calldata a, address attestor, bytes4 station, uint256 at)
        internal
        pure
        returns (bool)
    {
        if (a.signatures.length != 1) revert SignatureCount();
        if (recover(hash(a), a.signatures[0]) != attestor) revert WrongAttestor();
        if (!_eq(a.request.url, url(station, at)) || !_eq(a.request.method, "GET")) revert WrongRequest();
        if (bytes(a.request.header).length != 0 || bytes(a.request.body).length != 0) revert WrongRequest();
        // What fills the key is decided by the conditions, so they are pinned exactly.
        if (!_eq(a.attConditions, CONDITIONS)) revert WrongConditions();
        if (!_eq(a.additionParams, PARAMS)) revert WrongParams();
        AttNetworkResponseResolve[] calldata rr = a.reponseResolve;
        if (
            rr.length != 1 || !_eq(rr[0].keyName, "raw") || bytes(rr[0].parseType).length != 0
                || !_eq(rr[0].parsePath, "$[0].rawOb")
        ) revert WrongResolves();
        uint256 proven = a.timestamp / 1000;
        if (proven < at || proven > at + MAX_AGE) revert StaleReport();

        bytes memory raw = _raw(bytes(a.data));
        return hasSnow(raw, _header(raw, station, at));
    }

    function url(bytes4 station, uint256 at) internal pure returns (string memory) {
        (uint256 y, uint256 m, uint256 d) = civil(at / 1 days);
        return string.concat(
            BASE, string(abi.encodePacked(station)), "&format=json&date=", _two(y / 100), _two(y % 100), _two(m), _two(d), "_", _clock(at)
        );
    }

    /// The report inside `{"raw":"…"}`: plain printable text with nothing escaped.
    function _raw(bytes calldata d) private pure returns (bytes memory) {
        uint256 n = d.length;
        uint256 p = OPEN.length;
        if (n < p + 2 || n > 1000 || keccak256(d[:p]) != keccak256(OPEN) || d[n - 2] != '"' || d[n - 1] != "}") revert BadData();
        bytes calldata r = d[p:n - 2];
        for (uint256 i; i < r.length; ++i) {
            if (r[i] < 0x20 || r[i] > 0x7e || r[i] == '"' || r[i] == "\\") revert BadData();
        }
        return r;
    }

    /// Checks `METAR RJCC 251130Z ` (or SPECI, with or without COR) and returns where the weather starts.
    function _header(bytes memory raw, bytes4 station, uint256 at) private pure returns (uint256 i) {
        if (_has(raw, 0, "METAR ") || _has(raw, 0, "SPECI ")) i = 6;
        else revert WrongReport();
        if (_has(raw, i, "COR ")) i += 4;
        (,, uint256 d) = civil(at / 1 days);
        bytes memory want = abi.encodePacked(station, " ", _two(d), _clock(at), "Z ");
        if (!_has(raw, i, want)) revert WrongReport();
        i += want.length;
    }

    /// Looks for falling snow in the observed part of a report: SN alone or with other weather
    /// (-SN, +SHSN, -RASN), but not drifting or blowing snow (DRSN, BLSN), recent snow (RESN), or
    /// anything after the observation (remarks, or a forecast such as TEMPO SN).
    function hasSnow(bytes memory raw, uint256 i) internal pure returns (bool) {
        uint256 n = raw.length;
        while (i < n) {
            uint256 e = i;
            while (e < n && raw[e] != " ") ++e;
            if (_is(raw, i, e, "RMK") || _is(raw, i, e, "TEMPO") || _is(raw, i, e, "BECMG") || _is(raw, i, e, "NOSIG")) return false;
            if (_snowing(raw, i, e)) return true;
            i = e + 1;
        }
        return false;
    }

    /// One word. Weather is written as an optional sign and then two-letter codes.
    function _snowing(bytes memory raw, uint256 i, uint256 e) private pure returns (bool snow) {
        if (i < e && (raw[i] == "+" || raw[i] == "-")) ++i;
        uint256 len = e - i;
        if (len < 2 || len > 8 || len % 2 != 0) return false;
        for (uint256 k = i; k < e; k += 2) {
            bytes2 c = bytes2(raw[k]) | (bytes2(raw[k + 1]) >> 8);
            if (c == "SN") snow = true;
            else if (
                c != "SH" && c != "TS" && c != "FZ" && c != "RA" && c != "DZ" && c != "SG" && c != "PL" && c != "GS"
                    && c != "GR" && c != "IC" && c != "UP"
            ) return false;
        }
    }

    // ---- text -------------------------------------------------------------------------------

    function _has(bytes memory s, uint256 at, bytes memory w) private pure returns (bool) {
        if (at + w.length > s.length) return false;
        for (uint256 i; i < w.length; ++i) {
            if (s[at + i] != w[i]) return false;
        }
        return true;
    }

    function _is(bytes memory s, uint256 from, uint256 to, bytes memory w) private pure returns (bool) {
        return to - from == w.length && _has(s, from, w);
    }

    /// Hours and minutes, HHMM.
    function _clock(uint256 at) private pure returns (string memory) {
        return string.concat(_two(at % 1 days / 1 hours), _two(at % 1 hours / 1 minutes));
    }

    function _two(uint256 v) private pure returns (string memory) {
        bytes memory b = new bytes(2);
        b[0] = bytes1(uint8(48 + v / 10));
        b[1] = bytes1(uint8(48 + v % 10));
        return string(b);
    }

    /// Year, month and day of a day count since 1970-01-01 (Howard Hinnant's civil_from_days).
    function civil(uint256 day) internal pure returns (uint256 y, uint256 m, uint256 d) {
        uint256 z = day + 719468;
        uint256 era = z / 146097;
        uint256 doe = z - era * 146097;
        uint256 yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
        uint256 doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        uint256 mp = (5 * doy + 2) / 153;
        d = doy - (153 * mp + 2) / 5 + 1;
        m = mp < 10 ? mp + 3 : mp - 9;
        y = yoe + era * 400 + (m <= 2 ? 1 : 0);
    }

    function _eq(string calldata a, string memory b) private pure returns (bool) {
        return keccak256(bytes(a)) == keccak256(bytes(b));
    }
}
