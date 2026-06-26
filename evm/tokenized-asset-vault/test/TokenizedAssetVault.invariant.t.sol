// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {AssetRegistry} from "../src/AssetRegistry.sol";
import {TokenizedAssetVault} from "../src/TokenizedAssetVault.sol";
import {IValuationOracle} from "../src/interfaces/IValuationOracle.sol";
import {IAssetRegistry} from "../src/interfaces/IAssetRegistry.sol";
import {MockERC20} from "./mocks/MockERC20.sol";
import {MockValuationOracle} from "./mocks/MockValuationOracle.sol";

/**
 * @dev Drives deposit and redeem at a fixed price across a pool of actors and
 *      tracks settlement flow. Operator liquidity moves are deliberately left
 *      out so the accounting identity stays exact: a vault that only mints and
 *      burns must hold exactly the settlement it took in less what it paid out,
 *      and must always be able to cover every outstanding share.
 */
contract VaultHandler is Test {
    TokenizedAssetVault internal vault;
    MockERC20 internal settlement;
    bytes32 internal assetId;

    address[] internal actors;
    uint256 public ghostDeposited;
    uint256 public ghostRedeemed;

    constructor(TokenizedAssetVault vault_, MockERC20 settlement_, bytes32 assetId_) {
        vault = vault_;
        settlement = settlement_;
        assetId = assetId_;
        for (uint256 i = 0; i < 3; i++) {
            actors.push(makeAddr(string.concat("actor", vm.toString(i))));
        }
    }

    function _actor(uint256 seed) internal view returns (address) {
        return actors[seed % actors.length];
    }

    function deposit(uint256 actorSeed, uint256 assets) external {
        address actor = _actor(actorSeed);
        assets = bound(assets, 1, 1e24);

        settlement.mint(actor, assets);
        vm.startPrank(actor);
        settlement.approve(address(vault), assets);
        vault.deposit(assets, actor);
        vm.stopPrank();

        ghostDeposited += assets;
    }

    function redeem(uint256 actorSeed, uint256 shares) external {
        address actor = _actor(actorSeed);
        uint256 bal = vault.balanceOf(actor);
        if (bal == 0) return;
        shares = bound(shares, 1, bal);

        vm.prank(actor);
        uint256 out = vault.redeem(shares, actor, actor);
        ghostRedeemed += out;
    }
}

contract TokenizedAssetVaultInvariantTest is Test {
    AssetRegistry internal registry;
    MockValuationOracle internal oracle;
    MockERC20 internal settlement;
    TokenizedAssetVault internal vault;
    VaultHandler internal handler;

    address internal admin = makeAddr("admin");
    bytes32 internal constant ASSET = keccak256("INV-0001");
    uint256 internal constant PRICE = 1_037_500; // 1.0375 per share

    function setUp() public {
        vm.warp(1_700_000_000);

        registry = new AssetRegistry(admin);
        oracle = new MockValuationOracle();
        settlement = new MockERC20("USD Coin", "USDC", 6);

        vault = new TokenizedAssetVault(
            "Invariant Vault",
            "iVAULT",
            IERC20(address(settlement)),
            IAssetRegistry(address(registry)),
            ASSET,
            IValuationOracle(address(oracle)),
            3650 days, // staleness effectively disabled for the invariant run
            admin
        );

        vm.startPrank(admin);
        registry.registerAsset(ASSET, "ipfs://inv");
        registry.verifyAsset(ASSET);
        vm.stopPrank();

        oracle.setValuation(ASSET, PRICE, block.timestamp);

        handler = new VaultHandler(vault, settlement, ASSET);
        targetContract(address(handler));
    }

    /// @dev The vault can always cover every outstanding share at the current price.
    function invariant_solventAgainstOutstandingShares() public view {
        assertLe(vault.previewRedeem(vault.totalSupply()), vault.liquidity());
    }

    /// @dev On-chain settlement equals total deposited minus total redeemed.
    function invariant_settlementAccounting() public view {
        assertEq(vault.liquidity(), handler.ghostDeposited() - handler.ghostRedeemed());
    }

    /// @dev Shares only exist because settlement backed them on the way in.
    function invariant_noFreeShares() public view {
        if (vault.totalSupply() > 0) {
            assertGt(vault.liquidity(), 0);
        }
    }
}
