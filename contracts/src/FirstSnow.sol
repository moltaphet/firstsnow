// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {SnowProof, Attestation} from "./SnowProof.sol";

/// A gift that opens with the first snow.
///
/// Someone locks money for someone else and names an airport. The first time that airport reports
/// falling snow, anyone can bring Primus's proof of the report and the money goes to the receiver.
/// If no snow comes by the chosen date, it goes back to the giver. Nobody can stop, change or
/// redirect a gift once it is given: the contract has no owner and no fee.
contract FirstSnow {
    enum State {
        None,
        Waiting,
        Opened,
        Returned
    }

    struct Gift {
        address from;
        uint40 given; // when it was given; only later reports count
        uint40 until; // the last moment snow counts
        State state;
        address to;
        bytes4 station; // ICAO airport code
        uint40 snowAt; // the report that opened it
        uint256 amount;
        string note; // public, like everything here
    }

    error Bad();
    error WrongState();
    error NotSnow();
    error OutsideDates();
    error TooEarly();
    error PayFailed();

    event Given(uint256 indexed id, address indexed from, address indexed to, bytes4 station, uint256 amount, uint40 until);
    event Opened(uint256 indexed id, address indexed to, uint256 amount, uint40 snowAt);
    event Returned(uint256 indexed id, address indexed from, uint256 amount);

    uint256 public constant MAX_WAIT = 400 days;
    /// Time after the last date to prove snow that fell just before it.
    uint256 public constant GRACE = 3 days;
    uint256 public constant MAX_NOTE = 280;

    address public immutable attestor;
    Gift[] private _gifts;

    constructor(address attestor_) {
        if (attestor_ == address(0)) revert Bad();
        attestor = attestor_;
    }

    function give(address to, bytes4 station, uint40 until, string calldata note) external payable returns (uint256 id) {
        if (msg.value == 0 || to == address(0) || to == address(this) || bytes(note).length > MAX_NOTE) revert Bad();
        if (until <= block.timestamp || until > block.timestamp + MAX_WAIT) revert Bad();
        for (uint256 i; i < 4; ++i) {
            bytes1 c = station[i];
            if (!((c >= "A" && c <= "Z") || (i > 0 && c >= "0" && c <= "9"))) revert Bad();
        }
        id = _gifts.length;
        _gifts.push(Gift(msg.sender, uint40(block.timestamp), until, State.Waiting, to, station, 0, msg.value, note));
        emit Given(id, msg.sender, to, station, msg.value, until);
    }

    /// Opens a gift with the proof that its airport reported snow at `snowAt`. Anyone may call it;
    /// the money only ever goes to the receiver.
    function open(uint256 id, uint40 snowAt, Attestation calldata proof) external {
        Gift storage g = _waiting(id);
        if (snowAt <= g.given || snowAt > g.until || snowAt % 60 != 0) revert OutsideDates();
        if (!SnowProof.verifySnow(proof, attestor, g.station, snowAt)) revert NotSnow();
        g.state = State.Opened;
        g.snowAt = snowAt;
        emit Opened(id, g.to, g.amount, snowAt);
        _pay(g.to, g.amount);
    }

    /// No snow came: the money goes back to the giver. Anyone may call it.
    function giveBack(uint256 id) external {
        Gift storage g = _waiting(id);
        if (block.timestamp <= g.until + GRACE) revert TooEarly();
        g.state = State.Returned;
        emit Returned(id, g.from, g.amount);
        _pay(g.from, g.amount);
    }

    function count() external view returns (uint256) {
        return _gifts.length;
    }

    function get(uint256 id) external view returns (Gift memory) {
        return _gifts[id];
    }

    /// Up to `n` gifts, newest first, starting below `before` (pass count() for the latest).
    function latest(uint256 before, uint256 n) external view returns (Gift[] memory out) {
        if (before > _gifts.length) before = _gifts.length;
        if (n > before) n = before;
        out = new Gift[](n);
        for (uint256 i; i < n; ++i) {
            out[i] = _gifts[before - 1 - i];
        }
    }

    function _waiting(uint256 id) private view returns (Gift storage g) {
        if (id >= _gifts.length) revert WrongState();
        g = _gifts[id];
        if (g.state != State.Waiting) revert WrongState();
    }

    function _pay(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert PayFailed();
    }
}
