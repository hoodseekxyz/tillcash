// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title TillCash
/// @notice Two simple things, no owner, no fee, no upgrade.
///         1. The drawer: put coins in, pick a date. Nobody can take them out before that date, not even you.
///            Only the wallet that put them in can take them out. The date can be moved later, never sooner.
///         2. The stamp: one per wallet per coin. It is a "I read this receipt" mark. It is worth nothing.
/// @dev    Coins that shrink balances on their own (rebasing) are not supported.
interface IERC20Min {
    function balanceOf(address) external view returns (uint256);
}

contract TillCash {
    struct Slip {
        address token;
        uint64 shutAt;
        address owner;
        uint64 until;
        bool taken;
        uint256 amount;
    }

    uint256 public constant MIN_TIME = 1 hours;
    uint256 public constant MAX_TIME = 4 * 365 days;

    Slip[] private _slips;
    mapping(address token => uint256[]) private _byToken;
    mapping(address owner => uint256[]) private _byOwner;
    /// @notice Coins of this token in the drawer now.
    mapping(address token => uint256) public inDrawer;

    mapping(address token => uint256) public stampsOn;
    mapping(address wallet => uint256) public stampsBy;
    mapping(address wallet => mapping(address token => bool)) public stamped;

    uint256 private _lock = 1;

    event Shut(uint256 indexed id, address indexed token, address indexed owner, uint256 amount, uint64 until);
    event Later(uint256 indexed id, uint64 until);
    event Opened(uint256 indexed id, address indexed token, address indexed owner, uint256 amount);
    event Stamped(address indexed wallet, address indexed token, uint256 stampsOnToken);

    error Busy();
    error NotACoin();
    error NothingIn();
    error BadDate();
    error NotYours();
    error TooEarly(uint64 until);
    error AlreadyTaken();
    error AlreadyStamped();
    error CoinRefused();

    modifier oneAtATime() {
        if (_lock != 1) revert Busy();
        _lock = 2;
        _;
        _lock = 1;
    }

    /// @notice Put coins in the drawer until a date. Approve this contract first.
    function shut(address token, uint256 amount, uint64 until) external oneAtATime returns (uint256 id) {
        if (token.code.length == 0) revert NotACoin();
        if (until < block.timestamp + MIN_TIME || until > block.timestamp + MAX_TIME) revert BadDate();
        uint256 before = IERC20Min(token).balanceOf(address(this));
        _call(token, abi.encodeWithSelector(0x23b872dd, msg.sender, address(this), amount));
        uint256 got = IERC20Min(token).balanceOf(address(this)) - before;
        if (got == 0) revert NothingIn();

        id = _slips.length;
        _slips.push(Slip(token, uint64(block.timestamp), msg.sender, until, false, got));
        _byToken[token].push(id);
        _byOwner[msg.sender].push(id);
        inDrawer[token] += got;
        emit Shut(id, token, msg.sender, got, until);
    }

    /// @notice Move the date later. It can never move sooner.
    function later(uint256 id, uint64 until) external {
        Slip storage s = _slips[id];
        if (s.owner != msg.sender) revert NotYours();
        if (s.taken) revert AlreadyTaken();
        if (until <= s.until || until > block.timestamp + MAX_TIME) revert BadDate();
        s.until = until;
        emit Later(id, until);
    }

    /// @notice Take your coins back once the date has come.
    function open(uint256 id) external oneAtATime {
        Slip storage s = _slips[id];
        if (s.owner != msg.sender) revert NotYours();
        if (s.taken) revert AlreadyTaken();
        if (block.timestamp < s.until) revert TooEarly(s.until);
        s.taken = true;
        inDrawer[s.token] -= s.amount;
        emit Opened(id, s.token, s.owner, s.amount);
        _call(s.token, abi.encodeWithSelector(0xa9059cbb, s.owner, s.amount));
    }

    /// @notice Stamp a coin's receipt. Once per wallet per coin.
    function stamp(address token) external {
        if (token.code.length == 0) revert NotACoin();
        if (stamped[msg.sender][token]) revert AlreadyStamped();
        stamped[msg.sender][token] = true;
        unchecked {
            stampsBy[msg.sender]++;
            emit Stamped(msg.sender, token, ++stampsOn[token]);
        }
    }

    function slipCount() external view returns (uint256) {
        return _slips.length;
    }

    function slip(uint256 id) external view returns (Slip memory) {
        return _slips[id];
    }

    function slipsOfToken(address token, uint256 from, uint256 max) external view returns (uint256[] memory ids, Slip[] memory list) {
        return _page(_byToken[token], from, max);
    }

    function slipsOfOwner(address owner, uint256 from, uint256 max) external view returns (uint256[] memory ids, Slip[] memory list) {
        return _page(_byOwner[owner], from, max);
    }

    /// @dev Newest first. `from` counts back from the newest.
    function _page(uint256[] storage all, uint256 from, uint256 max) private view returns (uint256[] memory ids, Slip[] memory list) {
        uint256 n = all.length > from ? all.length - from : 0;
        if (n > max) n = max;
        ids = new uint256[](n);
        list = new Slip[](n);
        for (uint256 i; i < n; ++i) {
            ids[i] = all[all.length - 1 - from - i];
            list[i] = _slips[ids[i]];
        }
    }

    function _call(address token, bytes memory data) private {
        (bool ok, bytes memory out) = token.call(data);
        if (!ok || (out.length != 0 && !abi.decode(out, (bool)))) revert CoinRefused();
    }
}
