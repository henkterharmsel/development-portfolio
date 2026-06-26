// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {AssetRegistry} from "../src/AssetRegistry.sol";
import {TokenizedAssetVault} from "../src/TokenizedAssetVault.sol";
import {IValuationOracle} from "../src/interfaces/IValuationOracle.sol";
import {IAssetRegistry} from "../src/interfaces/IAssetRegistry.sol";
import {MockERC20} from "./mocks/MockERC20.sol";
import {MockValuationOracle} from "./mocks/MockValuationOracle.sol";

contract TokenizedAssetVaultTest is Test {
    AssetRegistry internal registry;
    MockValuationOracle internal oracle;
    MockERC20 internal settlement;
    TokenizedAssetVault internal vault;

    address internal admin = makeAddr("admin");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal stranger = makeAddr("stranger");

    bytes32 internal constant ASSET = keccak256("RE-NL-0001");
    uint256 internal constant ONE_SHARE = 1e18;
    uint256 internal constant MAX_STALENESS = 1 hours;
    uint256 internal constant UNIT = 1e6; // settlement is 6 decimals
    uint256 internal constant PRICE = 1_000_000; // 1.00 settlement per share

    event Deposit(
        address indexed caller,
        address indexed receiver,
        uint256 assets,
        uint256 shares,
        uint256 pricePerShare
    );
    event Redeem(
        address indexed caller,
        address indexed receiver,
        address indexed owner,
        uint256 assets,
        uint256 shares,
        uint256 pricePerShare
    );

    function setUp() public {
        vm.warp(1_700_000_000);

        registry = new AssetRegistry(admin);
        oracle = new MockValuationOracle();
        settlement = new MockERC20("USD Coin", "USDC", 6);

        vault = new TokenizedAssetVault(
            "Tokenized Real Estate NL-0001",
            "tRE-NL1",
            IERC20(address(settlement)),
            IAssetRegistry(address(registry)),
            ASSET,
            IValuationOracle(address(oracle)),
            MAX_STALENESS,
            admin
        );

        vm.startPrank(admin);
        registry.registerAsset(ASSET, "ipfs://docs/RE-NL-0001");
        registry.verifyAsset(ASSET);
        vm.stopPrank();

        oracle.setValuation(ASSET, PRICE, block.timestamp);

        settlement.mint(alice, 1_000_000 * UNIT);
        settlement.mint(bob, 1_000_000 * UNIT);
        vm.prank(alice);
        settlement.approve(address(vault), type(uint256).max);
        vm.prank(bob);
        settlement.approve(address(vault), type(uint256).max);
    }

    function _deposit(address who, uint256 assets) internal returns (uint256 shares) {
        vm.prank(who);
        shares = vault.deposit(assets, who);
    }

    // Deposit

    function test_deposit_mintsAtNav() public {
        uint256 assets = 100 * UNIT;
        uint256 expectedShares = (assets * ONE_SHARE) / PRICE;

        vm.expectEmit(true, true, false, true);
        emit Deposit(alice, alice, assets, expectedShares, PRICE);

        uint256 shares = _deposit(alice, assets);

        assertEq(shares, expectedShares);
        assertEq(vault.balanceOf(alice), expectedShares);
        assertEq(vault.totalSupply(), expectedShares);
        assertEq(settlement.balanceOf(address(vault)), assets);
        assertEq(vault.liquidity(), assets);
    }

    function test_deposit_pricesAboveAndBelowPar() public {
        oracle.setValuation(ASSET, 2 * PRICE, block.timestamp); // 2.00 per share
        uint256 shares = _deposit(alice, 100 * UNIT);
        assertEq(shares, (100 * UNIT * ONE_SHARE) / (2 * PRICE)); // half the shares

        oracle.setValuation(ASSET, PRICE / 2, block.timestamp); // 0.50 per share
        uint256 shares2 = _deposit(bob, 100 * UNIT);
        assertEq(shares2, (100 * UNIT * ONE_SHARE) / (PRICE / 2)); // double the shares
    }

    function test_deposit_toDifferentReceiver() public {
        vm.prank(alice);
        uint256 shares = vault.deposit(100 * UNIT, bob);
        assertEq(vault.balanceOf(bob), shares);
        assertEq(vault.balanceOf(alice), 0);
    }

    function test_deposit_revertsOnZeroAmount() public {
        vm.prank(alice);
        vm.expectRevert(TokenizedAssetVault.ZeroAmount.selector);
        vault.deposit(0, alice);
    }

    function test_deposit_revertsOnZeroReceiver() public {
        vm.prank(alice);
        vm.expectRevert(TokenizedAssetVault.ZeroAddress.selector);
        vault.deposit(100 * UNIT, address(0));
    }

    function test_deposit_revertsWhenSubShareDust() public {
        oracle.setValuation(ASSET, 10 * ONE_SHARE, block.timestamp); // price far above 1e18
        vm.prank(alice);
        vm.expectRevert(TokenizedAssetVault.ZeroShares.selector);
        vault.deposit(1, alice); // 1 * 1e18 / (10*1e18) = 0 shares
    }

    function test_deposit_revertsWhenPending() public {
        bytes32 other = keccak256("PENDING");
        vm.prank(admin);
        registry.registerAsset(other, "ipfs://pending");
        TokenizedAssetVault v2 = new TokenizedAssetVault(
            "v2",
            "v2",
            IERC20(address(settlement)),
            IAssetRegistry(address(registry)),
            other,
            IValuationOracle(address(oracle)),
            MAX_STALENESS,
            admin
        );
        oracle.setValuation(other, PRICE, block.timestamp);
        vm.prank(alice);
        settlement.approve(address(v2), type(uint256).max);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(TokenizedAssetVault.NotIssuable.selector, other));
        v2.deposit(100 * UNIT, alice);
    }

    function test_deposit_revertsWhenSuspended() public {
        vm.prank(admin);
        registry.suspendAsset(ASSET);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(TokenizedAssetVault.NotIssuable.selector, ASSET));
        vault.deposit(100 * UNIT, alice);
    }

    function test_deposit_revertsWhenRegistryPaused() public {
        vm.prank(admin);
        registry.pause();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(TokenizedAssetVault.NotIssuable.selector, ASSET));
        vault.deposit(100 * UNIT, alice);
    }

    function test_deposit_revertsWhenVaultPaused() public {
        vm.prank(admin);
        vault.pause();
        vm.prank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        vault.deposit(100 * UNIT, alice);
    }

    // Redeem

    function test_redeem_returnsAssetsAtNav() public {
        uint256 assets = 100 * UNIT;
        uint256 shares = _deposit(alice, assets);

        vm.expectEmit(true, true, true, true);
        emit Redeem(alice, alice, alice, assets, shares, PRICE);

        vm.prank(alice);
        uint256 out = vault.redeem(shares, alice, alice);

        assertEq(out, assets);
        assertEq(vault.balanceOf(alice), 0);
        assertEq(vault.totalSupply(), 0);
        assertEq(settlement.balanceOf(address(vault)), 0);
    }

    function test_redeem_viaAllowance() public {
        uint256 shares = _deposit(alice, 100 * UNIT);
        vm.prank(alice);
        vault.approve(bob, shares);

        vm.prank(bob);
        uint256 out = vault.redeem(shares, bob, alice);

        assertEq(out, 100 * UNIT);
        assertEq(settlement.balanceOf(bob), 1_000_000 * UNIT + 100 * UNIT);
        assertEq(vault.allowance(alice, bob), 0);
    }

    function test_redeem_revertsWithoutAllowance() public {
        uint256 shares = _deposit(alice, 100 * UNIT);
        vm.prank(bob);
        vm.expectRevert(
            abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, bob, 0, shares)
        );
        vault.redeem(shares, bob, alice);
    }

    function test_redeem_allowedWhenSuspended() public {
        uint256 shares = _deposit(alice, 100 * UNIT);
        vm.prank(admin);
        registry.suspendAsset(ASSET);
        vm.prank(alice);
        uint256 out = vault.redeem(shares, alice, alice);
        assertEq(out, 100 * UNIT);
    }

    function test_redeem_allowedWhenRetired() public {
        uint256 shares = _deposit(alice, 100 * UNIT);
        vm.prank(admin);
        registry.retireAsset(ASSET);
        vm.prank(alice);
        uint256 out = vault.redeem(shares, alice, alice);
        assertEq(out, 100 * UNIT);
    }

    function test_redeem_revertsWhenPayoutRoundsToZero() public {
        // A price that does not divide 1e18 evenly leaves a sub-unit payout for a
        // tiny position. Redeeming it would pay zero settlement, so it reverts
        // rather than burning shares for nothing.
        oracle.setValuation(ASSET, 1334, block.timestamp);
        vm.prank(alice);
        uint256 shares = vault.deposit(1, alice);
        assertGt(shares, 0);
        vm.prank(alice);
        vm.expectRevert(TokenizedAssetVault.ZeroAmount.selector);
        vault.redeem(shares, alice, alice);
    }

    function test_redeem_revertsOnZeroShares() public {
        vm.prank(alice);
        vm.expectRevert(TokenizedAssetVault.ZeroShares.selector);
        vault.redeem(0, alice, alice);
    }

    function test_redeem_revertsOnInsufficientLiquidity() public {
        uint256 shares = _deposit(alice, 100 * UNIT);
        // operator moves the settlement off-chain to fund the asset
        vm.prank(admin);
        vault.withdrawLiquidity(100 * UNIT, admin);

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                TokenizedAssetVault.InsufficientLiquidity.selector, 100 * UNIT, 0
            )
        );
        vault.redeem(shares, alice, alice);
    }

    function test_redeem_revertsWhenVaultPaused() public {
        uint256 shares = _deposit(alice, 100 * UNIT);
        vm.prank(admin);
        vault.pause();
        vm.prank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        vault.redeem(shares, alice, alice);
    }

    // Liquidity management

    function test_liquidityRoundTrip() public {
        uint256 shares = _deposit(alice, 100 * UNIT);

        vm.prank(admin);
        vault.withdrawLiquidity(100 * UNIT, admin);
        assertEq(vault.liquidity(), 0);

        // operator returns liquidity from off-chain proceeds
        settlement.mint(admin, 100 * UNIT);
        vm.startPrank(admin);
        settlement.approve(address(vault), 100 * UNIT);
        vault.provisionLiquidity(100 * UNIT);
        vm.stopPrank();
        assertEq(vault.liquidity(), 100 * UNIT);

        vm.prank(alice);
        uint256 out = vault.redeem(shares, alice, alice);
        assertEq(out, 100 * UNIT);
    }

    function test_withdrawLiquidity_revertsForNonRole() public {
        _deposit(alice, 100 * UNIT);
        bytes32 role = vault.LIQUIDITY_ROLE();
        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, stranger, role
            )
        );
        vault.withdrawLiquidity(1, stranger);
    }

    function test_withdrawLiquidity_revertsOnInsufficient() public {
        vm.prank(admin);
        vm.expectRevert(
            abi.encodeWithSelector(TokenizedAssetVault.InsufficientLiquidity.selector, 1, 0)
        );
        vault.withdrawLiquidity(1, admin);
    }

    // Oracle and staleness

    function test_pricePerShare_reflectsOracle() public {
        assertEq(vault.pricePerShare(), PRICE);
        oracle.setValuation(ASSET, 3 * PRICE, block.timestamp);
        assertEq(vault.pricePerShare(), 3 * PRICE);
    }

    function test_deposit_revertsOnStalePrice() public {
        oracle.setValuation(ASSET, PRICE, block.timestamp);
        vm.warp(block.timestamp + MAX_STALENESS + 1);
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                TokenizedAssetVault.StalePrice.selector,
                block.timestamp - MAX_STALENESS - 1,
                MAX_STALENESS
            )
        );
        vault.deposit(100 * UNIT, alice);
    }

    function test_deposit_revertsOnFutureTimestamp() public {
        oracle.setValuation(ASSET, PRICE, block.timestamp + 1 days);
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                TokenizedAssetVault.StalePrice.selector, block.timestamp + 1 days, MAX_STALENESS
            )
        );
        vault.deposit(100 * UNIT, alice);
    }

    function test_deposit_revertsOnZeroPrice() public {
        oracle.setValuation(ASSET, 0, block.timestamp);
        vm.prank(alice);
        vm.expectRevert(TokenizedAssetVault.ZeroPrice.selector);
        vault.deposit(100 * UNIT, alice);
    }

    function test_setOracle_swapsSource() public {
        MockValuationOracle next = new MockValuationOracle();
        next.setValuation(ASSET, 5 * PRICE, block.timestamp);
        vm.prank(admin);
        vault.setOracle(IValuationOracle(address(next)));
        assertEq(vault.pricePerShare(), 5 * PRICE);
    }

    function test_setOracle_revertsForNonRole() public {
        bytes32 role = vault.ORACLE_ADMIN_ROLE();
        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, stranger, role
            )
        );
        vault.setOracle(IValuationOracle(address(oracle)));
    }

    function test_setMaxStaleness_updates() public {
        vm.prank(admin);
        vault.setMaxStaleness(2 days);
        assertEq(vault.maxStaleness(), 2 days);
    }

    // Security properties

    /// @dev Pricing is oracle-driven, so a direct settlement donation must not
    ///      move the share price. This is why the ERC4626 inflation attack does
    ///      not apply to this vault.
    function test_donation_doesNotMovePrice() public {
        _deposit(alice, 100 * UNIT);
        uint256 priceBefore = vault.pricePerShare();

        settlement.mint(address(this), 500 * UNIT);
        assertTrue(settlement.transfer(address(vault), 500 * UNIT)); // donation

        assertEq(vault.pricePerShare(), priceBefore);
        // bob still mints at the same NAV despite the donation
        uint256 shares = _deposit(bob, 100 * UNIT);
        assertEq(shares, (100 * UNIT * ONE_SHARE) / PRICE);
    }

    function test_roundTrip_neverReturnsMoreThanDeposited() public {
        uint256 assets = 100 * UNIT + 12_345; // not a clean multiple
        uint256 shares = _deposit(alice, assets);
        vm.prank(alice);
        uint256 out = vault.redeem(shares, alice, alice);
        assertLe(out, assets);
    }

    // Construction guards

    function test_constructor_revertsOnZeroSettlement() public {
        vm.expectRevert(TokenizedAssetVault.ZeroAddress.selector);
        new TokenizedAssetVault(
            "n",
            "s",
            IERC20(address(0)),
            IAssetRegistry(address(registry)),
            ASSET,
            IValuationOracle(address(oracle)),
            MAX_STALENESS,
            admin
        );
    }

    function test_constructor_revertsOnZeroAssetId() public {
        vm.expectRevert(TokenizedAssetVault.ZeroAssetId.selector);
        new TokenizedAssetVault(
            "n",
            "s",
            IERC20(address(settlement)),
            IAssetRegistry(address(registry)),
            bytes32(0),
            IValuationOracle(address(oracle)),
            MAX_STALENESS,
            admin
        );
    }

    // Fuzz

    function testFuzz_depositRedeemRoundTrip(uint256 assets, uint256 price) public {
        assets = bound(assets, 1, 1e30);
        price = bound(price, 1, 1e18);
        oracle.setValuation(ASSET, price, block.timestamp);

        uint256 expectedShares = (assets * ONE_SHARE) / price;
        vm.assume(expectedShares > 0);
        // a sub-unit redemption value correctly reverts as dust; only round-trip
        // the cases where redemption pays out at least one settlement unit
        vm.assume((expectedShares * price) / ONE_SHARE > 0);

        settlement.mint(alice, assets);
        uint256 shares = _deposit(alice, assets);
        assertEq(shares, expectedShares);

        vm.prank(alice);
        uint256 out = vault.redeem(shares, alice, alice);
        // rounding always favors the vault: holder never extracts more than paid
        assertLe(out, assets);
    }

    function testFuzz_previewMatchesAction(uint256 assets, uint256 price) public {
        assets = bound(assets, 1, 1e30);
        price = bound(price, 1, 1e18);
        oracle.setValuation(ASSET, price, block.timestamp);
        vm.assume((assets * ONE_SHARE) / price > 0);

        uint256 previewed = vault.previewDeposit(assets);
        settlement.mint(alice, assets);
        uint256 shares = _deposit(alice, assets);
        assertEq(previewed, shares);
        assertEq(vault.previewRedeem(shares), (shares * price) / ONE_SHARE);
    }
}
