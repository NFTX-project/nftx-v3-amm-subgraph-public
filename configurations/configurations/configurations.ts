
import { NftxV3MainnetConfigurations } from "../../protocols/nftx-v3/config/deployments/nftx-v3-ethereum/configurations";
import { NftxV3GoerliConfigurations } from "../../protocols/nftx-v3/config/deployments/nftx-v3-goerli/configurations";
import { NftxV3ArbitrumConfigurations } from "../../protocols/nftx-v3/config/deployments/nftx-v3-arbitrum/configurations";
import { NftxV3SepoliaConfigurations } from "../../protocols/nftx-v3/config/deployments/nftx-v3-sepolia/configurations";
import { Configurations } from "./interface";
import { Deploy } from "./deploy";
import { log } from "@graphprotocol/graph-ts";

export function getNetworkConfigurations(deploy: i32): Configurations {
  switch (deploy) {
    
    case Deploy.NFTX_V3_GOERLI: {
      return new NftxV3GoerliConfigurations();
    }
    case Deploy.NFTX_V3_MAINNET: {
      return new NftxV3MainnetConfigurations();
    }
    case Deploy.NFTX_V3_SEPOLIA: {
      return new NftxV3SepoliaConfigurations();
    }
    case Deploy.NFTX_V3_ARBITRUM: {
      return new NftxV3ArbitrumConfigurations();
    }
   
    default: {
      log.critical(
        "No configurations found for deployment protocol/network",
        []
      );
      return new NftxV3SepoliaConfigurations();
    }
  }
}
