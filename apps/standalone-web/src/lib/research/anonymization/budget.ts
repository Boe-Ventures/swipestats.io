import { JEV_INPUT_USD_PER_MILLION } from "./policy";
// A single Noul request has a documented 32k per-question context limit.
// Reserve the whole limit before sending, including ambiguous failures. Never
// enable long context here without updating this bound and the budget tests.
export const JEV_REQUEST_RESERVE_USD =
  (32768 * JEV_INPUT_USD_PER_MILLION) / 1e6;
// One cumulative number, persisted by the caller in cursor.json. No ledger.
export class JevBudget {
  private changes = Promise.resolve();
  constructor(
    private total: number,
    readonly cap = 30,
    private save: (total: number) => Promise<void> = async () => undefined,
  ) {
    if (
      !Number.isFinite(total) ||
      total < 0 ||
      !Number.isFinite(cap) ||
      cap <= 0 ||
      cap > 30
    )
      throw new Error("Invalid Jev total or cap");
  }
  get spent() {
    return this.total;
  }
  private change(delta: number) {
    const next = this.changes.then(async () => {
      const total = Math.max(0, this.total + delta);
      if (total > this.cap) throw new Error("Jev budget cap reached");
      await this.save(total);
      this.total = total;
    });
    this.changes = next.catch(() => undefined);
    return next;
  }
  async reserve() {
    // Persist the maximum charge before sending, then refund the difference on
    // success. A crash keeps the small conservative charge in the same cursor.
    await this.change(JEV_REQUEST_RESERVE_USD);
    return JEV_REQUEST_RESERVE_USD;
  }
  async settle(reserved: number, inputTokens: number) {
    if (
      reserved !== JEV_REQUEST_RESERVE_USD ||
      !Number.isInteger(inputTokens) ||
      inputTokens < 0 ||
      inputTokens > 32768
    )
      throw new Error("Unexpected Jev usage; reserved charge retained");
    await this.change(
      (inputTokens * JEV_INPUT_USD_PER_MILLION) / 1e6 - reserved,
    );
  }
}
