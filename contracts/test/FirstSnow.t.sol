// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {SnowProof, Attestation, AttNetworkRequest, AttNetworkResponseResolve, Attestor} from "../src/SnowProof.sol";
import {FirstSnow} from "../src/FirstSnow.sol";

contract Refuses {}

contract Reenters {
    FirstSnow f;
    Attestation a;
    uint40 at;
    bool public tried;

    function set(FirstSnow f_, uint40 at_, Attestation calldata a_) external {
        (f, at) = (f_, at_);
        a = a_;
    }

    receive() external payable {
        tried = true;
        try f.open(0, at, a) {
            revert("opened twice");
        } catch {}
    }
}

contract Harness {
    function url(bytes4 s, uint256 at) external pure returns (string memory) {
        return SnowProof.url(s, at);
    }

    function snow(string calldata words) external pure returns (bool) {
        return SnowProof.hasSnow(bytes(words), 0);
    }
}

contract FirstSnowTest is Test {
    uint256 constant KEY = 0xA11CE;
    uint40 constant AT = 1798198200; // 2026-12-25 11:30 UTC
    bytes4 constant SAPPORO = "RJCC";
    string constant SNOWY = "METAR RJCC 251130Z 34013KT 1000 -SN FEW004 M04/M05 Q1001";

    Harness h = new Harness();
    FirstSnow f;
    address giver = makeAddr("giver");
    address friend = makeAddr("friend");

    function setUp() public {
        f = new FirstSnow(vm.addr(KEY));
        vm.deal(giver, 100 ether);
        vm.warp(AT - 1 days);
    }

    // ---- helpers

    function _give(address to) internal returns (uint256) {
        vm.prank(giver);
        return f.give{value: 1 ether}(to, SAPPORO, AT + 30 days, "hi");
    }

    function _unsigned(uint256 at, string memory raw) internal view returns (Attestation memory a) {
        a.recipient = giver;
        a.request = AttNetworkRequest(h.url(SAPPORO, at), "", "GET", "");
        a.reponseResolve = new AttNetworkResponseResolve[](1);
        a.reponseResolve[0] = AttNetworkResponseResolve("raw", "", "$[0].rawOb");
        a.data = string.concat('{"raw":"', raw, '"}');
        a.attConditions = '[{"op":"REVEAL_STRING","field":"$[0].rawOb","reveal_id":"raw"}]';
        a.timestamp = uint64((at + 600) * 1000);
        a.additionParams = '{"algorithmType":"proxytls"}';
    }

    function _sign(Attestation memory a, uint256 key) internal view returns (Attestation memory) {
        bytes32 d = this.hash(a);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, d);
        a.signatures = new bytes[](1);
        a.signatures[0] = abi.encodePacked(r, s, v);
        return a;
    }

    function hash(Attestation calldata a) external pure returns (bytes32) {
        return SnowProof.hash(a);
    }

    function _proof(uint256 at, string memory raw) internal view returns (Attestation memory) {
        return _sign(_unsigned(at, raw), KEY);
    }

    // ---- giving

    function test_give_locksMoneyAndTerms() public {
        uint256 id = _give(friend);
        FirstSnow.Gift memory g = f.get(id);
        assertEq(address(f).balance, 1 ether);
        assertEq(g.from, giver);
        assertEq(g.to, friend);
        assertEq(g.note, "hi");
        assertEq(uint8(g.state), uint8(FirstSnow.State.Waiting));
    }

    function test_give_refusesBadTerms() public {
        vm.startPrank(giver);
        uint40 u = AT + 30 days;
        vm.expectRevert(FirstSnow.Bad.selector);
        f.give(friend, SAPPORO, u, "");
        vm.expectRevert(FirstSnow.Bad.selector);
        f.give{value: 1}(address(0), SAPPORO, u, "");
        vm.expectRevert(FirstSnow.Bad.selector);
        f.give{value: 1}(address(f), SAPPORO, u, "");
        vm.expectRevert(FirstSnow.Bad.selector);
        f.give{value: 1}(friend, SAPPORO, uint40(block.timestamp), "");
        vm.expectRevert(FirstSnow.Bad.selector);
        f.give{value: 1}(friend, SAPPORO, uint40(block.timestamp + 401 days), "");
        vm.expectRevert(FirstSnow.Bad.selector);
        f.give{value: 1}(friend, "RJ&C", u, "");
        vm.expectRevert(FirstSnow.Bad.selector);
        f.give{value: 1}(friend, "1JCC", u, "");
        vm.expectRevert(FirstSnow.Bad.selector);
        f.give{value: 1}(friend, SAPPORO, u, string(new bytes(281)));
    }

    // ---- opening

    function test_open_byAnyone_paysOnlyTheReceiver() public {
        uint256 id = _give(friend);
        vm.prank(makeAddr("stranger"));
        f.open(id, AT, _proof(AT, SNOWY));
        assertEq(friend.balance, 1 ether);
        assertEq(uint8(f.get(id).state), uint8(FirstSnow.State.Opened));
        Attestation memory a = _proof(AT, SNOWY);
        vm.expectRevert(FirstSnow.WrongState.selector);
        f.open(id, AT, a);
    }

    function test_open_refusesReportsWithoutSnow() public {
        _give(friend);
        Attestation memory a = _proof(AT, "METAR RJCC 251130Z 34013KT 9999 FEW020 M04/M09 Q1001 RMK SNB15E20");
        vm.expectRevert(FirstSnow.NotSnow.selector);
        f.open(0, AT, a);
    }

    function test_open_refusesSnowOutsideTheDates() public {
        _give(friend);
        uint40 given = f.get(0).given;
        Attestation memory a = _proof(AT, SNOWY);
        vm.expectRevert(FirstSnow.OutsideDates.selector);
        f.open(0, given, a);
        vm.expectRevert(FirstSnow.OutsideDates.selector);
        f.open(0, AT + 30 days + 60, a);
        vm.expectRevert(FirstSnow.OutsideDates.selector);
        f.open(0, AT + 1, a);
    }

    /// Asked for 11:45, the service answers with the 11:30 report.
    function test_open_refusesAReportOfAnotherMinuteOrPlace() public {
        _give(friend);
        Attestation memory a = _proof(AT + 900, SNOWY);
        vm.expectRevert(SnowProof.WrongReport.selector);
        f.open(0, AT + 900, a);
        a = _proof(AT, "METAR RJCH 251130Z 34013KT 1000 -SN M04/M05 Q1001");
        vm.expectRevert(SnowProof.WrongReport.selector);
        f.open(0, AT, a);
        a = _proof(AT, "TAF RJCC 251130Z 34013KT 1000 -SN");
        vm.expectRevert(SnowProof.WrongReport.selector);
        f.open(0, AT, a);
    }

    function test_open_refusesAStaleOrEarlyProof() public {
        _give(friend);
        Attestation memory a = _unsigned(AT, SNOWY);
        a.timestamp = uint64((uint256(AT) + 20 days + 1) * 1000);
        a = _sign(a, KEY);
        vm.expectRevert(SnowProof.StaleReport.selector);
        f.open(0, AT, a);
        a.timestamp = uint64((uint256(AT) - 1) * 1000);
        a = _sign(a, KEY);
        vm.expectRevert(SnowProof.StaleReport.selector);
        f.open(0, AT, a);
    }

    function test_open_refusesOtherSigners_andAnyChangedField() public {
        _give(friend);
        Attestation memory a = _sign(_unsigned(AT, SNOWY), 0xBAD);
        vm.expectRevert(SnowProof.WrongAttestor.selector);
        f.open(0, AT, a);

        a = _unsigned(AT, SNOWY);
        a.request.url = string.concat(a.request.url, "&x=1");
        a = _sign(a, KEY);
        vm.expectRevert(SnowProof.WrongRequest.selector);
        f.open(0, AT, a);

        a = _unsigned(AT, SNOWY);
        a.request.header = "x";
        a = _sign(a, KEY);
        vm.expectRevert(SnowProof.WrongRequest.selector);
        f.open(0, AT, a);

        a = _unsigned(AT, SNOWY);
        a.attConditions = '[{"op":"REVEAL_STRING","field":"$[1].rawOb","reveal_id":"raw"}]';
        a = _sign(a, KEY);
        vm.expectRevert(SnowProof.WrongConditions.selector);
        f.open(0, AT, a);

        a = _unsigned(AT, SNOWY);
        a.reponseResolve[0].parsePath = "$[0].name";
        a = _sign(a, KEY);
        vm.expectRevert(SnowProof.WrongResolves.selector);
        f.open(0, AT, a);

        a = _unsigned(AT, SNOWY);
        a.additionParams = "{}";
        a = _sign(a, KEY);
        vm.expectRevert(SnowProof.WrongParams.selector);
        f.open(0, AT, a);

        a = _proof(AT, string.concat(SNOWY, '","raw":"x'));
        vm.expectRevert(SnowProof.BadData.selector);
        f.open(0, AT, a);
    }

    function test_open_cannotBeReentered() public {
        Reenters r = new Reenters();
        _give(address(r));
        Attestation memory a = _proof(AT, SNOWY);
        r.set(f, AT, a);
        vm.prank(giver);
        f.give{value: 5 ether}(friend, SAPPORO, AT + 30 days, "");
        f.open(0, AT, a);
        assertTrue(r.tried());
        assertEq(address(r).balance, 1 ether);
        assertEq(address(f).balance, 5 ether);
    }

    // ---- giving back

    function test_giveBack_onlyAfterTheGrace_andOnlyToTheGiver() public {
        _give(friend);
        vm.warp(AT + 30 days + 3 days);
        vm.expectRevert(FirstSnow.TooEarly.selector);
        f.giveBack(0);
        vm.warp(block.timestamp + 1);
        vm.prank(friend);
        f.giveBack(0);
        assertEq(giver.balance, 100 ether);
        vm.expectRevert(FirstSnow.WrongState.selector);
        f.giveBack(0);
    }

    function test_receiverThatRefusesMoney_canStillBeGivenBack() public {
        _give(address(new Refuses()));
        Attestation memory a = _proof(AT, SNOWY);
        vm.expectRevert(FirstSnow.PayFailed.selector);
        f.open(0, AT, a);
        vm.warp(AT + 40 days);
        f.giveBack(0);
        assertEq(giver.balance, 100 ether);
    }

    function test_latest_isNewestFirst() public {
        for (uint256 i; i < 3; ++i) {
            vm.prank(giver);
            f.give{value: i + 1}(friend, SAPPORO, AT + 30 days, "");
        }
        FirstSnow.Gift[] memory g = f.latest(99, 2);
        assertEq(g.length, 2);
        assertEq(g[0].amount, 3);
        assertEq(f.latest(1, 9).length, 1);
        assertEq(f.latest(0, 9).length, 0);
    }

    // ---- reading a report

    function test_snowWords() public view {
        string[12] memory yes = ["SN", "-SN", "+SN", "-SHSN", "+TSSN", "SHSNRA", "-RASN", "FZRASN", "9999 -SN BR", "BLSN SN", "-SN TEMPO 1000", "SNPL"];
        for (uint256 i; i < yes.length; ++i) assertTrue(h.snow(yes[i]), yes[i]);
        string[18] memory no = [
            "", "-RA", "BLSN", "DRSN", "RESN", "VCSN", "SG", "TEMPO 0800 SN", "BECMG -SN", "NOSIG SN", "RMK SNB05", "SNOW", "XXSN",
            "SN/////", "NSW", "//", "CAVOK", "-"
        ];
        for (uint256 i; i < no.length; ++i) assertFalse(h.snow(no[i]), no[i]);
    }

    function test_url() public view {
        assertEq(h.url("RJCC", AT), "https://aviationweather.gov/api/data/metar?ids=RJCC&format=json&date=20261225_1130");
        assertEq(h.url("KBTV", 1835395140), "https://aviationweather.gov/api/data/metar?ids=KBTV&format=json&date=20280228_2359");
        assertEq(h.url("KBTV", 1835395200), "https://aviationweather.gov/api/data/metar?ids=KBTV&format=json&date=20280229_0000");
    }

    /// Whatever happens, the contract holds exactly the gifts still waiting.
    function testFuzz_moneyInEqualsMoneyWaiting(uint256 seed) public {
        uint256 held;
        Attestation memory a = _proof(AT, SNOWY);
        for (uint256 i; i < 6; ++i) {
            uint256 amount = 1 + (uint256(keccak256(abi.encode(seed, i))) % 5 ether);
            vm.prank(giver);
            f.give{value: amount}(friend, SAPPORO, AT + 1 days, "");
            held += amount;
        }
        for (uint256 i; i < 6; ++i) {
            if ((seed >> i) & 1 == 1) {
                f.open(i, AT, a);
                held -= f.get(i).amount;
            }
        }
        assertEq(address(f).balance, held);
        vm.warp(AT + 5 days);
        for (uint256 i; i < 6; ++i) {
            if ((seed >> i) & 1 == 0) f.giveBack(i);
        }
        assertEq(address(f).balance, 0);
        assertEq(giver.balance + friend.balance, 100 ether);
    }
}

/// Real attestations from Primus's production attestor, unedited, made on 2026-12-25 (UTC).
contract RealProofTest is Test {
    address constant PRIMUS = 0x5Ed3176045F68617B0958a61ac1868875C98C14d;
    FirstSnow f;
    address friend = makeAddr("friend");
    Attestation a;

    function _load(string memory name) internal {
        string memory j = vm.readFile(string.concat("test/fixtures/att-", name, ".json"));
        a.recipient = vm.parseJsonAddress(j, ".recipient");
        a.request = AttNetworkRequest(
            vm.parseJsonString(j, ".request.url"),
            vm.parseJsonString(j, ".request.header"),
            vm.parseJsonString(j, ".request.method"),
            vm.parseJsonString(j, ".request.body")
        );
        a.reponseResolve.push(
            AttNetworkResponseResolve(
                vm.parseJsonString(j, ".reponseResolve[0].keyName"),
                vm.parseJsonString(j, ".reponseResolve[0].parseType"),
                vm.parseJsonString(j, ".reponseResolve[0].parsePath")
            )
        );
        a.data = vm.parseJsonString(j, ".data");
        a.attConditions = vm.parseJsonString(j, ".attConditions");
        a.timestamp = uint64(vm.parseJsonUint(j, ".timestamp"));
        a.additionParams = vm.parseJsonString(j, ".additionParams");
        a.signatures.push(vm.parseJsonBytes(j, ".signatures[0]"));
    }

    function _give(bytes4 station) internal {
        vm.warp(1798198200 - 1 days);
        f = new FirstSnow(PRIMUS);
        f.give{value: 1 ether}(friend, station, 1798198200 + 30 days, "");
    }

    function test_sapporo_opens() public {
        _load("RJCC");
        _give("RJCC");
        f.open(0, 1798198200, a);
        assertEq(friend.balance, 1 ether);
    }

    function test_burlington_opens() public {
        _load("KBTV");
        _give("KBTV");
        f.open(0, 1798199640, a); // 11:54
        assertEq(friend.balance, 1 ether);
    }

    function test_toronto_hadNoSnow() public {
        _load("CYYZ");
        _give("CYYZ");
        vm.expectRevert(FirstSnow.NotSnow.selector);
        f.open(0, 1798197600, a); // 11:20
    }

    function test_changedReportIsRefused() public {
        _load("CYYZ");
        _give("CYYZ");
        a.data = '{"raw":"SPECI CYYZ 251120Z 25018G25KT 15SM -SN BKN052 M02/M10 A2965"}';
        vm.expectRevert(SnowProof.WrongAttestor.selector);
        f.open(0, 1798197600, a);
    }
}
