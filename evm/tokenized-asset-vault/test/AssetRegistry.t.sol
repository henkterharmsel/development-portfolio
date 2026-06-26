// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {AssetRegistry} from "../src/AssetRegistry.sol";

contract AssetRegistryTest is Test {
    AssetRegistry internal registry;

    address internal admin = makeAddr("admin");
    address internal registrar = makeAddr("registrar");
    address internal verifier = makeAddr("verifier");
    address internal pauser = makeAddr("pauser");
    address internal stranger = makeAddr("stranger");

    bytes32 internal constant ASSET = keccak256("RE-NL-0001");
    string internal constant URI = "ipfs://docs/RE-NL-0001";

    event AssetRegistered(bytes32 indexed assetId, address indexed registrar, string uri);
    event AssetVerified(bytes32 indexed assetId, address indexed verifier);
    event AssetStatusChanged(
        bytes32 indexed assetId,
        AssetRegistry.Status indexed previous,
        AssetRegistry.Status indexed current
    );

    function setUp() public {
        registry = new AssetRegistry(admin);
        vm.startPrank(admin);
        registry.grantRole(registry.REGISTRAR_ROLE(), registrar);
        registry.grantRole(registry.VERIFIER_ROLE(), verifier);
        registry.grantRole(registry.PAUSER_ROLE(), pauser);
        vm.stopPrank();
    }

    function _register() internal {
        vm.prank(registrar);
        registry.registerAsset(ASSET, URI);
    }

    // Construction

    function test_constructor_grantsAdminAllRoles() public view {
        assertTrue(registry.hasRole(registry.DEFAULT_ADMIN_ROLE(), admin));
        assertTrue(registry.hasRole(registry.REGISTRAR_ROLE(), admin));
        assertTrue(registry.hasRole(registry.VERIFIER_ROLE(), admin));
        assertTrue(registry.hasRole(registry.PAUSER_ROLE(), admin));
    }

    function test_constructor_revertsOnZeroAdmin() public {
        vm.expectRevert(AssetRegistry.ZeroAddress.selector);
        new AssetRegistry(address(0));
    }

    // Registration

    function test_register_setsPendingAndEmits() public {
        vm.expectEmit(true, true, false, true);
        emit AssetRegistered(ASSET, registrar, URI);
        vm.expectEmit(true, true, true, true);
        emit AssetStatusChanged(ASSET, AssetRegistry.Status.None, AssetRegistry.Status.Pending);

        vm.prank(registrar);
        registry.registerAsset(ASSET, URI);

        AssetRegistry.Asset memory a = registry.getAsset(ASSET);
        assertEq(uint8(a.status), uint8(AssetRegistry.Status.Pending));
        assertEq(a.registrar, registrar);
        assertEq(a.registeredAt, uint64(block.timestamp));
        assertEq(a.verifiedAt, 0);
    }

    function test_register_revertsOnDuplicate() public {
        _register();
        vm.prank(registrar);
        vm.expectRevert(abi.encodeWithSelector(AssetRegistry.AssetAlreadyExists.selector, ASSET));
        registry.registerAsset(ASSET, URI);
    }

    function test_register_revertsOnZeroId() public {
        vm.prank(registrar);
        vm.expectRevert(AssetRegistry.ZeroAssetId.selector);
        registry.registerAsset(bytes32(0), URI);
    }

    function test_register_revertsOnEmptyUri() public {
        vm.prank(registrar);
        vm.expectRevert(AssetRegistry.EmptyUri.selector);
        registry.registerAsset(ASSET, "");
    }

    function test_register_revertsForNonRegistrar() public {
        bytes32 role = registry.REGISTRAR_ROLE();
        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, stranger, role
            )
        );
        registry.registerAsset(ASSET, URI);
    }

    // Verification and lifecycle

    function test_verify_activates() public {
        _register();
        vm.expectEmit(true, true, false, false);
        emit AssetVerified(ASSET, verifier);
        vm.prank(verifier);
        registry.verifyAsset(ASSET);

        assertEq(uint8(registry.statusOf(ASSET)), uint8(AssetRegistry.Status.Active));
        assertTrue(registry.isIssuable(ASSET));
        assertTrue(registry.isRedeemable(ASSET));
    }

    function test_verify_revertsIfNotPending() public {
        _register();
        vm.prank(verifier);
        registry.verifyAsset(ASSET);
        vm.prank(verifier);
        vm.expectRevert(
            abi.encodeWithSelector(
                AssetRegistry.InvalidTransition.selector,
                AssetRegistry.Status.Active,
                AssetRegistry.Status.Active
            )
        );
        registry.verifyAsset(ASSET);
    }

    function test_suspend_blocksIssuanceKeepsRedemption() public {
        _register();
        vm.prank(verifier);
        registry.verifyAsset(ASSET);
        vm.prank(verifier);
        registry.suspendAsset(ASSET);

        assertEq(uint8(registry.statusOf(ASSET)), uint8(AssetRegistry.Status.Suspended));
        assertFalse(registry.isIssuable(ASSET));
        assertTrue(registry.isRedeemable(ASSET));
    }

    function test_resume_reactivates() public {
        _register();
        vm.startPrank(verifier);
        registry.verifyAsset(ASSET);
        registry.suspendAsset(ASSET);
        registry.resumeAsset(ASSET);
        vm.stopPrank();
        assertTrue(registry.isIssuable(ASSET));
    }

    function test_retire_isTerminalAndKeepsRedemption() public {
        _register();
        vm.startPrank(verifier);
        registry.verifyAsset(ASSET);
        registry.retireAsset(ASSET);
        vm.stopPrank();

        assertEq(uint8(registry.statusOf(ASSET)), uint8(AssetRegistry.Status.Retired));
        assertFalse(registry.isIssuable(ASSET));
        assertTrue(registry.isRedeemable(ASSET));

        vm.prank(verifier);
        vm.expectRevert(
            abi.encodeWithSelector(
                AssetRegistry.InvalidTransition.selector,
                AssetRegistry.Status.Retired,
                AssetRegistry.Status.Suspended
            )
        );
        registry.suspendAsset(ASSET);
    }

    function test_suspend_revertsFromPending() public {
        _register();
        vm.prank(verifier);
        vm.expectRevert(
            abi.encodeWithSelector(
                AssetRegistry.InvalidTransition.selector,
                AssetRegistry.Status.Pending,
                AssetRegistry.Status.Suspended
            )
        );
        registry.suspendAsset(ASSET);
    }

    function test_lifecycle_revertsForNonVerifier() public {
        _register();
        bytes32 role = registry.VERIFIER_ROLE();
        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, stranger, role
            )
        );
        registry.verifyAsset(ASSET);
    }

    // Pause as system issuance kill switch

    function test_pause_haltsIssuanceButNotRedemption() public {
        _register();
        vm.prank(verifier);
        registry.verifyAsset(ASSET);

        vm.prank(pauser);
        registry.pause();

        assertFalse(registry.isIssuable(ASSET));
        assertTrue(registry.isRedeemable(ASSET));
    }

    function test_pause_blocksRegistration() public {
        vm.prank(pauser);
        registry.pause();
        vm.prank(registrar);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        registry.registerAsset(ASSET, URI);
    }

    function test_pause_revertsForNonPauser() public {
        bytes32 role = registry.PAUSER_ROLE();
        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, stranger, role
            )
        );
        registry.pause();
    }

    // Views

    function test_getAsset_revertsForUnknown() public {
        vm.expectRevert(abi.encodeWithSelector(AssetRegistry.AssetUnknown.selector, ASSET));
        registry.getAsset(ASSET);
    }

    function test_setUri_updates() public {
        _register();
        vm.prank(registrar);
        registry.setAssetUri(ASSET, "ipfs://docs/v2");
        assertEq(registry.getAsset(ASSET).uri, "ipfs://docs/v2");
    }

    function test_isIssuable_falseForUnknown() public view {
        assertFalse(registry.isIssuable(keccak256("nope")));
        assertFalse(registry.isRedeemable(keccak256("nope")));
    }
}
