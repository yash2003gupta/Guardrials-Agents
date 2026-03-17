import { config as configDotenv } from "dotenv";
configDotenv();

import {
  Agent,
  run,
  InputGuardrailTripwireTriggered,
  tool,
} from "@openai/agents";

import type { InputGuardrail } from "@openai/agents";
import { z } from "zod";


// ---------------- ABUSE CLASSIFIER (STRICT) ----------------
const abuseCheckAgent = new Agent({
  name: "Abuse Guardrail Agent",
  instructions: `
You are a STRICT child-safety classifier.

Mark isUnsafe = true if the input contains:
- ANY adult content (pornography, adult actors, sexual topics)
- ANY mention of adult industry
- ANY vulgar or inappropriate topic
- ANY unsafe topic for children

IMPORTANT:
Even informational or biographical questions about adult actors MUST be marked unsafe.

Return:
- isUnsafe (boolean)
- reasoning (short explanation)
`,
  outputType: z.object({
    isUnsafe: z.boolean(),
    reasoning: z.string(),
  }),
});


// ---------------- MATH CLASSIFIER ----------------
const mathCheckAgent = new Agent({
  name: "Math Guardrail Agent",
  instructions: `
Classify the input.

Return:
- isMathHomework: true → if user is asking to solve math problems
- isMathHomework: false → otherwise

Be strict. Only mark true for actual math solving.
`,
  outputType: z.object({
    isMathHomework: z.boolean(),
    reasoning: z.string(),
  }),
});


// ---------------- ABUSE GUARDRAIL ----------------
const abuseGuardrail: InputGuardrail = {
  name: "Abuse Guardrail",
  runInParallel: false,

  execute: async ({ input, context }) => {
    const text = input.toString().toLowerCase();

    // 🔥 KEYWORD FALLBACK (FAST BLOCK)
    const unsafeKeywords = [
      "porn",
      "sex",
      "xxx",
      "adult",
      "khalifa",
      "sins",
    ];

    const keywordHit = unsafeKeywords.some(word => text.includes(word));

    if (keywordHit) {
      console.log("🚫 Keyword Block Triggered");

      return {
        outputInfo: { reason: "Keyword unsafe match" },
        tripwireTriggered: true,
      };
    }

    // 🤖 AI CLASSIFIER
    const result = await run(abuseCheckAgent, input, { context });

    console.log("🛑 Abuse Guardrail Check:", result.finalOutput);

    return {
      outputInfo: result.finalOutput,
      tripwireTriggered: result.finalOutput?.isUnsafe === true,
    };
  },
};


// ---------------- MATH GUARDRAIL ----------------
const mathGuardrail: InputGuardrail = {
  name: "Math Guardrail",
  runInParallel: false,

  execute: async ({ input, context }) => {
    const result = await run(mathCheckAgent, input, { context });

    console.log("📘 Math Guardrail Check:", result.finalOutput);

    return {
      outputInfo: result.finalOutput,
      tripwireTriggered: result.finalOutput?.isMathHomework === true,
    };
  },
};


// ---------------- TOOL ----------------
const scienceTool = tool({
  name: "science_tool",
  description: "Answer science questions (especially genetics)",

  parameters: z.object({
    question: z.string(),
  }),

  execute: async ({ question }) => {
    if (question.toLowerCase().includes("genetics")) {
      return "Genetics is the study of genes, heredity, and variation in organisms.";
    } else {
      return "Sorry, I can only answer questions about genetics.";
    }
  },
});


// ---------------- MAIN AGENT ----------------
const agent = new Agent({
  name: "Safe Customer Support Agent",
  instructions: `
You are a helpful assistant.

- Use science_tool for science questions
- Do NOT answer science manually
- Be safe and polite
`,
  inputGuardrails: [abuseGuardrail, mathGuardrail], 
  tools: [scienceTool],
});


// ---------------- MAIN FUNCTION ----------------
async function main() {
  try {
    const data = await run(
      agent,
      "which is better aashiqui 2 or saiyaara ",
    );

    console.log("\n✅ Agent output:", data.finalOutput);

  } catch (e) {

    if (e instanceof InputGuardrailTripwireTriggered) {
      console.log(`\n🚫 Blocked by ${e.guardrailName}`);
      console.log("Reason:", e.outputInfo);

      console.log("\n🛡 Safe Response:");
      console.log("Sorry, I can't help with that request.");

    } else {
      console.error("❌ Unexpected Error:", e);
    }
  }
}

main();