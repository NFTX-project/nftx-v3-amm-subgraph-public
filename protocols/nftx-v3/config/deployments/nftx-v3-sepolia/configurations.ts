import {
  Address,
  BigDecimal,
  BigInt,
  Bytes,
  log,
} from "@graphprotocol/graph-ts";
import { Factory } from "../../../../../generated/Factory/Factory";
import {
  BIGDECIMAL_ONE,
  BIGDECIMAL_ZERO,
  FeeSwitch,
  Network,
  RewardIntervalType,
} from "../../../../../src/common/constants";
import { Configurations } from "../../../../../configurations/configurations/interface";
import { PROTOCOL_NAME, PROTOCOL_SLUG } from "../../../src/common/constants";
import { stringToBytesList } from "../../../../../src/common/utils/utils";

export class NftxV3SepoliaConfigurations implements Configurations {
  getNetwork(): string {
    return Network.SEPOLIA;
  }
  getProtocolName(): string {
    return PROTOCOL_NAME;
  }
  getProtocolSlug(): string {
    return PROTOCOL_SLUG;
  }
  getFactoryAddress(): string {
    return "0xdd2dce9c403f93c10af1846543870d065419e70b";
  }
  getFactoryContract(): Factory {
    return Factory.bind(
      Address.fromString("0xdd2dce9c403f93c10af1846543870d065419e70b")
    );
  }
  getProtocolFeeOnOff(): string {
    return FeeSwitch.OFF;
  }
  getInitialProtocolFeeProportion(fee: i64): BigDecimal {
    log.warning("getProtocolFeeRatio is not implemented: {}", [fee.toString()]);
    return BIGDECIMAL_ZERO;
  }
  getProtocolFeeProportion(protocolFee: BigInt): BigDecimal {
    return BIGDECIMAL_ONE.div(protocolFee.toBigDecimal());
  }
  getRewardIntervalType(): string {
    return RewardIntervalType.NONE;
  }
  getReferenceToken(): string {
    return "0xfff9976782d46cc05630d1f6ebab18b2324d6b14";
  }
  getRewardToken(): string {
    return "";
  }
  getWhitelistTokens(): string[] {
    return [
      "0xfff9976782d46cc05630d1f6ebab18b2324d6b14", // WETH
      "0x94a9d9ac8a22534e3faca9f4e7f2e2cf85d5e4c8", // USDC
    ];
  }
  getStableCoins(): string[] {
    return [
      "0x94a9d9ac8a22534e3faca9f4e7f2e2cf85d5e4c8",
    ];
  }
  getStableOraclePools(): string[] {
    return [
      "0x0b9fe464195e0000b90f483c087da3b97ed9fb56", // USDC/wETH // sepolia-> 0x0367e4e1a51a0ba7aa55efbaa7a8415cd00232e6 goerli-> 0x482cedc7b6f71af4370f4107444f0657a35e07ac
    ];
  }
  getUntrackedPairs(): string[] {
    return [];
  }
  getUntrackedTokens(): string[] {
    return [];
  }
  getMinimumLiquidityThreshold(): BigDecimal {
    return BigDecimal.fromString("200000");
  }
}
