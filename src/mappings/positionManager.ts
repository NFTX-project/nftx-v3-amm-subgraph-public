import { Address, BigDecimal, BigInt, log } from "@graphprotocol/graph-ts";
import {
  DecreaseLiquidity,
  IncreaseLiquidity,
  Transfer,
} from "../../generated/NonFungiblePositionManager/NonFungiblePositionManager";
import { Position, Token } from "../../generated/schema";
import {
  BIGDECIMAL_ZERO,
  BIGINT_ZERO,
  INT_ONE,
  INT_ZERO,
  Network,
  ZERO_ADDRESS,
} from "../common/constants";
import { calculateETHLocked, getLiquidityPool } from "../common/entities/pool";
import {
  getOrCreatePosition,
  savePositionSnapshot,
} from "../common/entities/position";
import { getOrCreateToken } from "../common/entities/token";
import {
  convertTokenToDecimal,
  safeDivBigDecimal,
  sumBigIntListByIndex,
} from "../common/utils/utils";
import { getOrCreateProtocol } from "../common/entities/protocol";
import { getOrCreateAccount } from "../common/entities/account";
import { NetworkConfigs } from "../../configurations/configure";
import { getNetworkConfigurations } from "../../configurations/configurations/configurations";

export function getUSDValueFromNativeTokens(
  tokens: Token[],
  amounts: BigInt[]
): BigDecimal {
  let usdValue = BIGDECIMAL_ZERO;
  for (let i = INT_ZERO; i < tokens.length; i++) {
    const amountConverted = convertTokenToDecimal(
      amounts[i],
      tokens[i].decimals
    );
    usdValue = usdValue.plus(
      amountConverted.times(tokens[i].lastPriceUSD as BigDecimal)
    );
  }
  return usdValue;
}

export function handleIncreaseLiquidity(event: IncreaseLiquidity): void {
  // let account = getOrCreateAccount(event.transaction.from);
  // let txTo = event.transaction.to;
  // if(txTo){
    //   if(NetworkConfigs.getNetwork() == Network.GOERLI && txTo == Address.fromString("0x040fe06abc3c099772dee413de138937bf053543")) {
      //     account = getOrCreateAccount(txTo)
      //     } 
  // }
  

  const position = getOrCreatePosition(event, event.params.tokenId, event.address);

  // position was not able to be fetched
  if (position == null) {
    log.error("Position not found for transfer tx: {}, position: {}", [
      event.transaction.hash.toHexString(),
      event.params.tokenId.toString(),
    ]);
    return;
  }
let account = getOrCreateAccount(Address.fromString(position.account))

  const pool = getLiquidityPool(position.pool);
  const protocol = getOrCreateProtocol();

  if (!pool) {
    log.warning("Pool not found for position: {}", [position.id.toHexString()]);
    return;
  }

  if (position.liquidity == BIGINT_ZERO) {
    if (isReOpened(position)) {
      pool.openPositionCount += INT_ONE;
      pool.closedPositionCount -= INT_ONE;
      account.openPositionCount += INT_ONE;
      account.closedPositionCount -= INT_ONE;
      protocol.openPositionCount += INT_ONE;
      position.hashClosed = null;
      position.blockNumberClosed = null;
      position.timestampClosed = null;
    } else {
      pool.openPositionCount += INT_ONE;
      pool.positionCount += INT_ONE;
      account.openPositionCount += INT_ONE;
      account.positionCount += INT_ONE;
      protocol.openPositionCount += INT_ONE;
      protocol.cumulativePositionCount += INT_ONE;
    }
  }

  const token0 = getOrCreateToken(event, pool.inputTokens[INT_ZERO], false);
  const token1 = getOrCreateToken(event, pool.inputTokens[INT_ONE], false);

  position.liquidity = position.liquidity.plus(event.params.liquidity);
  position.liquidityUSD = safeDivBigDecimal(
    position.liquidity.toBigDecimal(),
    pool.totalLiquidity.toBigDecimal()
  ).times(pool.totalLiquidityUSD);

  position.liquidityETH = safeDivBigDecimal(
    position.liquidity.toBigDecimal(),
    pool.totalLiquidity.toBigDecimal()
  ).times(pool.totalLiquidityETH);
  position.cumulativeDepositTokenAmounts = sumBigIntListByIndex([
    position.cumulativeDepositTokenAmounts,
    [event.params.amount0, event.params.amount1],
  ]);
  position.cumulativeDepositUSD = getUSDValueFromNativeTokens(
    [token0, token1],
    position.cumulativeDepositTokenAmounts
  );
  position.depositCount += INT_ONE;

  pool.save();
  account.save();
  position.save();
  protocol.save();

  savePositionSnapshot(position, event);
  calculateETHLocked(pool);
}

export function handleDecreaseLiquidity(event: DecreaseLiquidity): void {
  const position = getOrCreatePosition(event, event.params.tokenId, event.address);

  // position was not able to be fetched
  if (position == null) {
    log.error("Position not found for transfer tx: {}, position: {}", [
      event.transaction.hash.toHexString(),
      event.params.tokenId.toString(),
    ]);
    return;
  }
  let account = getOrCreateAccount(Address.fromString(position.account))

  const pool = getLiquidityPool(position.pool);
  const protocol = getOrCreateProtocol();

  if (!pool) {
    log.warning("Pool not found for position: {}", [position.id.toHexString()]);
    return;
  }

  const token0 = getOrCreateToken(event, pool.inputTokens[INT_ZERO], false);
  const token1 = getOrCreateToken(event, pool.inputTokens[INT_ONE], false);

  position.liquidity = position.liquidity.minus(event.params.liquidity);
  position.liquidityUSD = safeDivBigDecimal(
    position.liquidity.toBigDecimal(),
    pool.totalLiquidity.toBigDecimal()
  ).times(pool.totalLiquidityUSD);
  position.cumulativeWithdrawTokenAmounts = sumBigIntListByIndex([
    position.cumulativeWithdrawTokenAmounts,
    [event.params.amount0, event.params.amount1],
  ]);
  position.cumulativeWithdrawUSD = getUSDValueFromNativeTokens(
    [token0, token1],
    position.cumulativeWithdrawTokenAmounts
  );
  position.withdrawCount += INT_ONE;

  if (isClosed(position)) {
    pool.openPositionCount -= INT_ONE;
    pool.closedPositionCount += INT_ONE;
    account.openPositionCount -= INT_ONE;
    account.closedPositionCount += INT_ONE;
    protocol.openPositionCount -= INT_ONE;
    position.hashClosed = event.transaction.hash;
    position.blockNumberClosed = event.block.number;
    position.timestampClosed = event.block.timestamp;
  }

  pool.save();
  account.save();
  position.save();
  protocol.save();


  savePositionSnapshot(position, event);
  calculateETHLocked(pool);
}

export function handleTransfer(event: Transfer): void {
  //TODO to remove once we redeploy.
  if (event.params.from == ZERO_ADDRESS ) {
const account = getOrCreateAccount(event.params.to);
account.save()
    const position = getOrCreatePosition(event, event.params.tokenId, event.address, event.params.to);
    return;
  }

  if(NetworkConfigs.getNetwork() == Network.GOERLI && event.params.from == Address.fromString("0xfe60863328735ae7eb289cab99b37235add768fa")) {
  return;
  } 

  const position = getOrCreatePosition(event, event.params.tokenId, event.address);
  const account = getOrCreateAccount(event.params.to);

  // position was not able to be fetched
  if (position == null) {
    log.error("Position not found for transfer tx: {}, position: {}", [
      event.transaction.hash.toHexString(),
      event.params.tokenId.toString(),
    ]);
    return;
  }

  const oldAccount = getOrCreateAccount(event.params.from);

  account.positionCount += INT_ONE;
  oldAccount.positionCount -= INT_ONE;

  if (isClosed(position)) {
    account.closedPositionCount += INT_ONE;
    oldAccount.closedPositionCount -= INT_ONE;
  } else {
    account.openPositionCount += INT_ONE;
    oldAccount.openPositionCount -= INT_ONE;
  }

  position.account = event.params.to.toHexString();

  account.save();
  oldAccount.save();
  position.save();
}

function isClosed(position: Position): boolean {
  return position.liquidity == BIGINT_ZERO;
}

function isReOpened(position: Position): boolean {
  if (position.hashClosed) {
    return true;
  }
  return false;
}
