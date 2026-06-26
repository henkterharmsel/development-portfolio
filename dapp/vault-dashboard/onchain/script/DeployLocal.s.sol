// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Script} from "forge-std/Script.sol";
import {TokenizedAssetVault} from "@vault-evm/TokenizedAssetVault.sol";
import {IValuationOracle} from "@vault-evm/interfaces/IValuationOracle.sol";
import {IAssetRegistry} from "@vault-evm/interfaces/IAssetRegistry.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {MockSettlement} from "../src/mocks/MockSettlement.sol";
import {MockValuationOracle} from "../src/mocks/MockValuationOracle.sol";
import {MockAssetRegistry} from "../src/mocks/MockAssetRegistry.sol";

contract DeployLocal is Script {
    function run() external {
        uint256 pk = vm.envOr("PRIVATE_KEY", uint256(0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80));
        address admin = vm.addr(pk);

        vm.startBroadcast(pk);
        MockSettlement settlement = new MockSettlement();
        MockValuationOracle oracle = new MockValuationOracle(1_050_000); // 1.05 at 6 decimals
        MockAssetRegistry registry = new MockAssetRegistry();
        bytes32 assetId = keccak256("LOCAL-ASSET");

        TokenizedAssetVault vault = new TokenizedAssetVault(
            "Vault Share", "vASSET", IERC20(address(settlement)), IAssetRegistry(address(registry)),
            assetId, IValuationOracle(address(oracle)), 1 days, admin
        );

        // Seed the deployer so deposits work out of the box.
        settlement.mint(admin, 1_000_000 * 1e6);
        vm.stopBroadcast();

        string memory json = "deployment";
        vm.serializeUint(json, "chainId", block.chainid);
        vm.serializeAddress(json, "settlement", address(settlement));
        vm.serializeAddress(json, "oracle", address(oracle));
        vm.serializeAddress(json, "registry", address(registry));
        string memory out = vm.serializeAddress(json, "vault", address(vault));
        vm.writeJson(out, "./deployments/local.json");
    }
}
