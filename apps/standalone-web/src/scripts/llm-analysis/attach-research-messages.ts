import { parseArgs } from "node:util";
import { resolve } from "node:path";
import {
  attachResearchMessages,
  readDatasetLines,
} from "@/lib/research/message-dataset";

const { values } = parseArgs({
  args: process.argv.slice(2),
  options: {
    dataset: { type: "string" },
    messages: { type: "string" },
    output: { type: "string" },
  },
});
if (
  !values.dataset ||
  !values.messages ||
  !values.output?.endsWith(".jsonl.gz")
)
  throw new Error(
    "Usage: attach-research-messages.ts --dataset quantitative.jsonl.gz --messages messages.jsonl.gz --output dataset-with-messages.jsonl.gz",
  );
if (resolve(values.messages) === resolve(values.output))
  throw new Error("Output must not overwrite the supplement");
await attachResearchMessages(
  values.dataset,
  readDatasetLines(values.messages),
  values.output,
);
console.log(
  JSON.stringify({ output: values.output, messageContent: "anonymized" }),
);
