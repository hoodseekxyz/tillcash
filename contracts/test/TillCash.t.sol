// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import {Test} from "forge-std/Test.sol";
import {TillCash} from "../src/TillCash.sol";

contract Coin {
    mapping(address => uint256) public balanceOf; mapping(address => mapping(address => uint256)) public allowance;
    function mint(address a, uint256 v) external { balanceOf[a] += v; }
    function approve(address s, uint256 v) external returns (bool) { allowance[msg.sender][s] = v; return true; }
    function transfer(address t, uint256 v) external virtual returns (bool) { _move(msg.sender, t, v); return true; }
    function transferFrom(address f, address t, uint256 v) external virtual returns (bool) { allowance[f][msg.sender] -= v; _move(f, t, v); return true; }
    function _move(address f, address t, uint256 v) internal virtual { balanceOf[f] -= v; balanceOf[t] += v; }
}
contract TaxCoin is Coin { function _move(address f, address t, uint256 v) internal override { balanceOf[f] -= v; balanceOf[t] += v - v / 10; } }
contract FalseCoin is Coin { function transferFrom(address, address, uint256) external pure override returns (bool) { return false; } }
contract SilentCoin { // no return value
    mapping(address => uint256) public balanceOf;
    function mint(address a, uint256 v) external { balanceOf[a] += v; }
    function transfer(address t, uint256 v) external { balanceOf[msg.sender] -= v; balanceOf[t] += v; }
    function transferFrom(address f, address t, uint256 v) external { balanceOf[f] -= v; balanceOf[t] += v; }
}
contract EvilCoin is Coin {
    TillCash till; uint256 id; uint8 mode;
    constructor(TillCash t) { till = t; }
    function arm(uint256 i, uint8 m) external { id = i; mode = m; }
    function _move(address f, address t, uint256 v) internal override {
        super._move(f, t, v);
        if (mode == 1) { mode = 0; till.open(id); } else if (mode == 2) { mode = 0; till.shut(address(this), 1, uint64(block.timestamp + 1 days)); }
    }
}

contract TillCashTest is Test {
    TillCash till; Coin coin; address ana = address(0xA11A); address bob = address(0xB0B);
    function setUp() public { vm.warp(1_800_000_000); till = new TillCash(); coin = new Coin(); coin.mint(ana, 1e27); vm.prank(ana); coin.approve(address(till), type(uint256).max); }
    function _shut(uint256 a, uint256 d) internal returns (uint256) { vm.prank(ana); return till.shut(address(coin), a, uint64(block.timestamp + d)); }

    function testShutThenOpen(uint256 a, uint256 d) public {
        a = bound(a, 1, 1e27); d = bound(d, 1 hours, 4 * 365 days);
        uint256 id = _shut(a, d); assertEq(till.inDrawer(address(coin)), a); assertEq(coin.balanceOf(ana), 1e27 - a);
        vm.warp(block.timestamp + d - 1); vm.prank(ana); vm.expectRevert(abi.encodeWithSelector(TillCash.TooEarly.selector, uint64(block.timestamp + 1))); till.open(id);
        vm.warp(block.timestamp + 1); vm.prank(ana); till.open(id);
        assertEq(coin.balanceOf(ana), 1e27); assertEq(till.inDrawer(address(coin)), 0);
        vm.prank(ana); vm.expectRevert(TillCash.AlreadyTaken.selector); till.open(id);
        vm.prank(ana); vm.expectRevert(TillCash.AlreadyTaken.selector); till.later(id, uint64(block.timestamp + 10 days));
    }
    function testOnlyOwner(address who) public {
        vm.assume(who != ana); uint256 id = _shut(5, 1 days); vm.warp(block.timestamp + 2 days);
        vm.startPrank(who); vm.expectRevert(TillCash.NotYours.selector); till.open(id); vm.expectRevert(TillCash.NotYours.selector); till.later(id, uint64(block.timestamp + 9 days));
    }
    function testDateOnlyLater(uint64 u) public {
        uint256 id = _shut(5, 10 days); uint64 was = till.slip(id).until; vm.prank(ana);
        if (u <= was || u > block.timestamp + 4 * 365 days) { vm.expectRevert(TillCash.BadDate.selector); till.later(id, u); assertEq(till.slip(id).until, was); }
        else { till.later(id, u); assertEq(till.slip(id).until, u); }
    }
    function testBadInputs() public {
        vm.startPrank(ana); uint64 ok = uint64(block.timestamp + 1 days);
        vm.expectRevert(TillCash.NotACoin.selector); till.shut(address(0x1234), 1, ok);
        vm.expectRevert(TillCash.NothingIn.selector); till.shut(address(coin), 0, ok);
        vm.expectRevert(TillCash.BadDate.selector); till.shut(address(coin), 1, uint64(block.timestamp + 1 hours - 1));
        vm.expectRevert(TillCash.BadDate.selector); till.shut(address(coin), 1, type(uint64).max);
        vm.expectRevert(TillCash.CoinRefused.selector); till.shut(address(coin), 2e27, ok);
        FalseCoin f = new FalseCoin(); vm.expectRevert(TillCash.CoinRefused.selector); till.shut(address(f), 1, ok);
    }
    function testTaxAndSilentCoins() public {
        TaxCoin t = new TaxCoin(); t.mint(ana, 1000); SilentCoin s = new SilentCoin(); s.mint(ana, 1000); vm.startPrank(ana); t.approve(address(till), 1000);
        uint256 a = till.shut(address(t), 1000, uint64(block.timestamp + 1 days)); assertEq(till.slip(a).amount, 900);
        uint256 b = till.shut(address(s), 1000, uint64(block.timestamp + 1 days)); vm.warp(block.timestamp + 1 days); till.open(a); till.open(b);
        assertEq(s.balanceOf(ana), 1000); assertEq(t.balanceOf(address(till)), 0);
    }
    function testReentry() public {
        EvilCoin e = new EvilCoin(till); e.mint(ana, 100); vm.startPrank(ana); e.approve(address(till), 100);
        uint256 id = till.shut(address(e), 100, uint64(block.timestamp + 1 days)); vm.warp(block.timestamp + 1 days);
        e.arm(id, 1); vm.expectRevert(TillCash.CoinRefused.selector); till.open(id);
        e.arm(id, 2); vm.expectRevert(TillCash.CoinRefused.selector); till.open(id);
        e.arm(id, 0); till.open(id); assertEq(e.balanceOf(ana), 100);
    }
    function testStamp() public {
        vm.startPrank(bob); till.stamp(address(coin)); vm.expectRevert(TillCash.AlreadyStamped.selector); till.stamp(address(coin));
        vm.expectRevert(TillCash.NotACoin.selector); till.stamp(address(0x99)); vm.stopPrank(); vm.prank(ana); till.stamp(address(coin));
        assertEq(till.stampsOn(address(coin)), 2); assertEq(till.stampsBy(bob), 1); assertTrue(till.stamped(bob, address(coin)));
    }
    function testPages() public {
        for (uint256 i = 1; i <= 7; i++) _shut(i, 1 days);
        (uint256[] memory ids, TillCash.Slip[] memory l) = till.slipsOfToken(address(coin), 0, 3); assertEq(ids.length, 3); assertEq(l[0].amount, 7); assertEq(l[2].amount, 5);
        (ids, l) = till.slipsOfOwner(ana, 5, 10); assertEq(ids.length, 2); assertEq(l[1].amount, 1);
        (ids,) = till.slipsOfOwner(ana, 7, 10); assertEq(ids.length, 0); (ids,) = till.slipsOfOwner(ana, 99, 10); assertEq(ids.length, 0);
    }
    function testNoOkb() public { vm.deal(ana, 1 ether); vm.prank(ana); (bool ok,) = address(till).call{value: 1}(""); assertFalse(ok); }

    /// A real Xeno coin on a copy of X Layer.
    function testRealXenoCoin() public {
        vm.createSelectFork("https://rpc.xlayer.tech"); TillCash t = new TillCash();
        address c = 0xC93544d6a2718d01B877CdCBC335eA497161e7A2; address pool = 0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32;
        vm.prank(pool); Coin(c).transfer(ana, 1e24); vm.startPrank(ana); Coin(c).approve(address(t), 1e24);
        uint256 id = t.shut(c, 1e24, uint64(block.timestamp + 30 days)); assertEq(t.inDrawer(c), 1e24);
        vm.warp(block.timestamp + 30 days); t.open(id); assertEq(Coin(c).balanceOf(ana), 1e24);
    }
}

contract Handler is Test {
    TillCash public till; Coin[2] public coins; address[3] who = [address(1001), address(1002), address(1003)];
    constructor(TillCash t) { till = t; for (uint256 i; i < 2; i++) { coins[i] = new Coin(); for (uint256 j; j < 3; j++) { coins[i].mint(who[j], 1e24); vm.prank(who[j]); coins[i].approve(address(t), type(uint256).max); } } }
    function shut(uint256 w, uint256 c, uint256 a, uint256 d) external { address p = who[w % 3]; Coin k = coins[c % 2]; uint256 b = k.balanceOf(p); if (b == 0) return; vm.prank(p); till.shut(address(k), bound(a, 1, b), uint64(block.timestamp + bound(d, 1 hours, 90 days))); }
    function open(uint256 i) external { uint256 n = till.slipCount(); if (n == 0) return; i %= n; TillCash.Slip memory s = till.slip(i); vm.prank(s.owner); if (s.taken || block.timestamp < s.until) vm.expectRevert(); till.open(i); }
    function later(uint256 i, uint256 d) external { uint256 n = till.slipCount(); if (n == 0) return; i %= n; TillCash.Slip memory s = till.slip(i); if (s.taken) return; uint64 u = uint64(uint256(s.until) + bound(d, 1, 30 days)); vm.prank(s.owner); if (u > block.timestamp + 4 * 365 days) vm.expectRevert(); till.later(i, u); }
    function wait_(uint256 d) external { vm.warp(block.timestamp + bound(d, 1, 20 days)); }
}
contract TillInvariant is Test {
    TillCash till; Handler h;
    function setUp() public { vm.warp(1_800_000_000); till = new TillCash(); h = new Handler(till); targetContract(address(h)); }
    /// The drawer always holds exactly what its open slips say.
    function invariant_drawerAddsUp() public view {
        for (uint256 c; c < 2; c++) { address k = address(h.coins(c)); uint256 sum; for (uint256 i; i < till.slipCount(); i++) { TillCash.Slip memory s = till.slip(i); if (s.token == k && !s.taken) sum += s.amount; }
            assertEq(sum, till.inDrawer(k)); assertEq(sum, Coin(k).balanceOf(address(till))); }
    }
}
