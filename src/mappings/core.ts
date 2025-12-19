import { Address, BigDecimal, BigInt } from "@graphprotocol/graph-ts";
import {
  Initialize,
  Mint as MintEvent,
  Burn as BurnEvent,
  Swap as SwapEvent,
  Collect as CollectEvent,
  Pool,
} from "../../generated/templates/Pool/Pool";
import {
  getDepositDeltas,
  incrementDepositHelper,
} from "../common/entities/deposit";
import { DexEventHandler } from "../common/dexEventHandler";
import { updateTokenPrices } from "../common/entities/token";
import { calculateETHLocked, calculatePrices, getLiquidityPool } from "../common/entities/pool";
import { getOrCreateTick } from "../common/entities/tick";
import { getSwapDeltas } from "../common/entities/swap";
import { getWithdrawDeltas } from "../common/entities/withdraw";
import { BIGDECIMAL_ONE, BIGDECIMAL_ZERO, BIGINT_ZERO } from "../common/constants";
import { Token } from "../../generated/schema";
import { sqrtPriceX96ToTokenPrices } from "../common/price/price";
import { NetworkConfigs } from "../../configurations/configure";

// Emitted when a given liquidity pool is first created.
function calculateInitialPricing(sqrtPriceX96: BigInt, token0: Token, token1: Token ) : void{
  let prices = sqrtPriceX96ToTokenPrices(sqrtPriceX96, token0 as Token, token1 as Token)
    if(token0.id == NetworkConfigs.getReferenceToken()){
      token0.lastPriceETH = BIGDECIMAL_ONE;
      if(token1.id == NetworkConfigs.getStableCoins()[0]){
        token0.lastPriceUSD = prices[1]
        token1.lastPriceUSD = BIGDECIMAL_ONE
      } else {
        token1.lastPriceUSD = prices[0].times(token0.lastPriceUSD!)
      }
      token1.lastPriceETH = prices[0]
    }else {
      token1.lastPriceETH = BIGDECIMAL_ONE;
      if(token0.id == NetworkConfigs.getStableCoins()[0]){
        token1.lastPriceUSD = prices[0]
        token0.lastPriceUSD = BIGDECIMAL_ONE
      }
      else {
        token0.lastPriceUSD = prices[1].times(token1.lastPriceUSD!)
      }
      token0.lastPriceETH = prices[1]
    }
    token0.save()
    token1.save()
}
export function handleInitialize(event: Initialize): void {
  const pool = getLiquidityPool(event.address.toHexString())!;
  let token0 = Token.load(pool.inputTokens[0])
  let token1 = Token.load(pool.inputTokens[1])
  // if (token0 && token1) {
  //   let sqrtPriceX96Actual = event.params.sqrtPriceX96;
  //   let prices = [BIGDECIMAL_ZERO, BIGDECIMAL_ZERO];
  //   if (token0.id == NetworkConfigs.getReferenceToken()) {
  //     if (token1._ethPricePool == "") {
  //       token1._ethPricePool = pool.id
  //       prices = calculatePrices(token0, token1, sqrtPriceX96Actual);
  //     } else {
  //       let poolContract = Pool.bind(Address.fromString(token1._ethPricePool));
  //       let slot0 = poolContract.try_slot0();
  //       if (!slot0.reverted) {
  //         sqrtPriceX96Actual = slot0.value.getSqrtPriceX96();
  //         prices = calculatePrices(token0, token1, sqrtPriceX96Actual);
  //       }
  //     }
  //     if (token1.id == NetworkConfigs.getStableCoins()[0]) {
  //       token0.lastPriceUSD = prices[1];
  //       token1.lastPriceETH = prices[0];
  //     } else {
  //       token1.lastPriceUSD = prices[1];
  //       token1.lastPriceETH = prices[0];
  //     }
  //   } else if (token1.id == NetworkConfigs.getReferenceToken()) {
  //     if (token0._ethPricePool == "") {
  //       token0._ethPricePool = pool.id
  //       prices = calculatePrices(token0, token1, sqrtPriceX96Actual);
  //     } else {
  //       let poolContract = Pool.bind(Address.fromString(token0._ethPricePool));
  //       let slot0 = poolContract.try_slot0();
  //       if (!slot0.reverted) {
  //         sqrtPriceX96Actual = slot0.value.getSqrtPriceX96();
  //         prices = calculatePrices(token0, token1, sqrtPriceX96Actual);
  //       }
  //     }
  //     if (token0.id == NetworkConfigs.getStableCoins()[0]) {
  //       token1.lastPriceUSD = prices[1];
  //       token0.lastPriceETH = prices[0];
  //     } else {
  //       token0.lastPriceUSD = prices[1];
  //       token0.lastPriceETH = prices[0];
  //     }
  //   }
  //   token0.save()
  //   token1.save()
  // }
  if (token0 && token1) {
    if(token0.id != NetworkConfigs.getReferenceToken() && token0._ethPricePool == ""){
      token0._ethPricePool = pool.id
      calculateInitialPricing(event.params.sqrtPriceX96, token0, token1)
    }
    if(token1.id != NetworkConfigs.getReferenceToken() && token1._ethPricePool == ""){
      token1._ethPricePool = pool.id
      calculateInitialPricing(event.params.sqrtPriceX96, token0, token1)
    }
  }

  pool.tick = BigInt.fromI32(event.params.tick);
  pool.save();
}

// Handle mint event emmitted from a pool contract.
export function handleMint(event: MintEvent): void {
  const pool = getLiquidityPool(event.address.toHexString())!;
  const deltas = getDepositDeltas(
    pool,
    event.params.amount,
    event.params.amount0,
    event.params.amount1,
    BigInt.fromI32(event.params.tickLower),
    BigInt.fromI32(event.params.tickUpper)
  );
  const dexEventHandler = new DexEventHandler(event, pool, false, deltas);
  dexEventHandler.createDeposit(
    event.transaction.from,
    getOrCreateTick(event, pool, BigInt.fromI32(event.params.tickLower)),
    getOrCreateTick(event, pool, BigInt.fromI32(event.params.tickUpper)),
    null
  );
  dexEventHandler.processLPBalanceChanges();
  incrementDepositHelper(dexEventHandler.pool.id);
}

// Handle burn event emmitted from a pool contract.
export function handleBurn(event: BurnEvent): void {
  const pool = getLiquidityPool(event.address.toHexString())!;
  const deltas = getWithdrawDeltas(
    pool,
    event.params.amount,
    BIGINT_ZERO,
    BIGINT_ZERO,
    BigInt.fromI32(event.params.tickLower),
    BigInt.fromI32(event.params.tickUpper)
  );

  const dexEventHandler = new DexEventHandler(event, pool, false, deltas);
  dexEventHandler.tickLower = getOrCreateTick(
    event,
    pool,
    BigInt.fromI32(event.params.tickLower)
  );
  dexEventHandler.tickUpper = getOrCreateTick(
    event,
    pool,
    BigInt.fromI32(event.params.tickUpper)
  );
  dexEventHandler.processLPBalanceChanges();
}

// Handle a swap event emitted from a pool contract.
export function handleSwap(event: SwapEvent): void {
 
  const pool = getLiquidityPool(event.address.toHexString())!;
  let poolName = "";
  let name = pool.name;
  if(name){
    poolName = name;
  }
  updateTokenPrices(event, event.params.sqrtPriceX96, poolName);
  const deltas = getSwapDeltas(
    pool,
    event.params.liquidity,
    event.params.amount0,
    event.params.amount1
  );

  const dexEventHandler = new DexEventHandler(event, pool, true, deltas);

  // 0 if amount0 is positive, 1 if amount1 is positive
  const tokenInIdx = event.params.amount0.gt(BIGINT_ZERO) ? 0 : 1;
  const tokenOutIdx = tokenInIdx === 0 ? 1 : 0;
  dexEventHandler.createSwap(
    tokenInIdx,
    tokenOutIdx,
    event.transaction.from,
    BigInt.fromI32(event.params.tick)
  );
  dexEventHandler.processLPBalanceChanges();


}

// Handle a collect event emitted from a pool contract.
// Collects uncollectedTokens
export function handleCollectPool(event: CollectEvent): void {

  const pool = getLiquidityPool(event.address.toHexString())!;
  const deltas = getWithdrawDeltas(
    pool,
    BIGINT_ZERO,
    event.params.amount0,
    event.params.amount1,
    BigInt.fromI32(event.params.tickLower),
    BigInt.fromI32(event.params.tickUpper)
  );

  const dexEventHandler = new DexEventHandler(event, pool, false, deltas);
  dexEventHandler.createWithdraw(event.transaction.from, null, null, null);
  dexEventHandler.processLPBalanceChanges();
}
