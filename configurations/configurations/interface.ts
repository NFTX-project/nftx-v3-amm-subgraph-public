import { Bytes, BigDecimal, BigInt } from "@graphprotocol/graph-ts";
import { Factory } from "../../generated/Factory/Factory";

export interface Configurations {
  getNetwork(): string;
  getProtocolName(): string;
  getProtocolSlug(): string;
  getFactoryAddress(): string;
  getFactoryContract(): Factory;
  getProtocolFeeOnOff(): string;
  getInitialProtocolFeeProportion(fee: i64): BigDecimal;
  getProtocolFeeProportion(protocolFee: BigInt): BigDecimal;
  getRewardIntervalType(): string;
  getReferenceToken(): string;
  getRewardToken(): string;
  getWhitelistTokens(): string[];
  getStableCoins(): string[];
  getStableOraclePools(): string[];
  getUntrackedPairs(): string[];
  getUntrackedTokens(): string[];
  getMinimumLiquidityThreshold(): BigDecimal;
}
