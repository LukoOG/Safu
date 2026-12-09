// Deploy SafuRegistry to BNB Chain.
//
//   SAFU_SIGNER_ADDRESS=0x... pnpm --filter contracts deploy:bsc
//
// Needs BSC_RPC_URL and DEPLOYER_PRIVATE_KEY (Hardhat config variables: set them as env vars
// or with `npx hardhat keystore set <NAME>`). SAFU_SIGNER_ADDRESS is the *address* of the API's
// signing key, never the key itself.
import { network } from "hardhat";
import { formatEther, getAddress, isAddress } from "viem";

const AGENT_ID = process.env.AGENT_ID_ADDRESS ?? "0x60b9262456de011f7d15a54cdd8c48baaa8b022f";
const signer = process.env.SAFU_SIGNER_ADDRESS;
if (!signer || !isAddress(signer)) throw new Error("Set SAFU_SIGNER_ADDRESS to the API signer's address");

const { viem } = await network.create();
const publicClient = await viem.getPublicClient();
const [deployer] = await viem.getWalletClients();
const owner = process.env.SAFU_OWNER_ADDRESS ?? deployer.account.address;

const chainId = await publicClient.getChainId();
const expectedChainId = Number(process.env.EXPECTED_CHAIN_ID ?? 56);
if (chainId !== expectedChainId) {
  throw new Error(`Connected to chain ${chainId}, expected ${expectedChainId} (BNB Smart Chain mainnet). Check BSC_RPC_URL.`);
}
const balance = await publicClient.getBalance({ address: deployer.account.address });
console.log(`Deploying SafuRegistry on chain ${chainId} from ${deployer.account.address} (balance ${formatEther(balance)} BNB)`);
if (balance === 0n) throw new Error("Deployer has no BNB. Fund it on BNB Smart Chain first.");
console.log(`  Agent ID contract: ${AGENT_ID}`);
console.log(`  Verdict signer:    ${signer}`);
console.log(`  Owner:             ${owner}`);

const registry = await viem.deployContract("SafuRegistry", [getAddress(AGENT_ID), getAddress(signer), getAddress(owner)]);
const block = await publicClient.getBlockNumber();

console.log(`\nSafuRegistry deployed at ${registry.address}`);
console.log(`\nAdd to api/.env:\nSAFU_REGISTRY_ADDRESS=${registry.address}\nSAFU_REGISTRY_DEPLOY_BLOCK=${block - 5n}`);
