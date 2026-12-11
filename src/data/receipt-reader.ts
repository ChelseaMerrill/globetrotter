import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { ReceiptReading } from "@/lib/receipt";

export type ReadResult =
  | { ok: true; reading: ReceiptReading }
  | { ok: false; reason: "unreadable" | "unavailable" | "not-set-up" };

const INSTRUCTIONS = `This is a photo of a receipt from a trip. Read it exactly as printed.

- items: one entry per purchased line, in printed order. price is the line total as printed (quantity × unit price), digits and decimal separator only. Skip lines that are only subtotals, taxes, tips, change or payment details.
- subtotal, tax, tip, total: as printed; null when the receipt doesn't show one. tax is only tax added on top of the items; if prices already include it, use null. tip includes service charges.
- currency: the ISO 4217 code implied by symbols, wording or the country; null if you can't tell.
- date: the purchase date as YYYY-MM-DD; null if not printed.
- Use null for anything you can't read with confidence rather than guessing.
- readable: false if this isn't a receipt, or it's too blurry, dark or cut off to read the amounts.`;

/**
 * Reads a receipt photo with Claude (F24): line items, tax, tip, total,
 * currency, date and merchant, as structured output. The owner always reviews
 * the result before anything is saved.
 *
 * Set RECEIPT_READER=fake (tests only) to use a canned reading instead.
 */
export async function readReceiptImage(
  image: { data: Buffer; mediaType: "image/jpeg" | "image/png" | "image/webp" },
  hint: string,
): Promise<ReadResult> {
  if (process.env.RECEIPT_READER === "fake" && process.env.VERCEL_ENV !== "production") {
    return fakeReading(hint);
  }
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, reason: "not-set-up" };

  const client = new Anthropic();
  try {
    const message = await client.beta.messages.parse({
      model: "claude-sonnet-5-5",
      max_tokens: 16000,
      // If a safety classifier declines, retry on the default fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { format: betaZodOutputFormat(ReceiptReading) },
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: image.mediaType,
                data: image.data.toString("base64"),
              },
            },
            { type: "text", text: INSTRUCTIONS },
          ],
        },
      ],
    });
    if (message.stop_reason === "refusal" || !message.parsed_output) {
      return { ok: false, reason: "unreadable" };
    }
    return { ok: true, reading: message.parsed_output };
  } catch (error) {
    if (error instanceof Anthropic.BadRequestError) {
      // e.g. an image the API can't decode.
      console.error("readReceipt rejected", error.status, error.message);
      return { ok: false, reason: "unreadable" };
    }
    if (error instanceof Anthropic.AuthenticationError) {
      console.error("readReceipt: the Anthropic API key was rejected");
      return { ok: false, reason: "not-set-up" };
    }
    if (error instanceof Anthropic.APIError || error instanceof Anthropic.APIConnectionError) {
      console.error("readReceipt failed", error.message);
      return { ok: false, reason: "unavailable" };
    }
    throw error;
  }
}

/**
 * Canned readings for e2e tests, chosen by a word in the photo's file name:
 * the brief's Flow 6 dinner at Cervejaria Ramiro (€187.40).
 */
function fakeReading(hint: string): ReadResult {
  if (hint.includes("blurry")) return { ok: false, reason: "unreadable" };
  if (hint.includes("unreachable")) return { ok: false, reason: "unavailable" };
  const partial = hint.includes("partial");
  return {
    ok: true,
    reading: {
      readable: true,
      merchant: "Cervejaria Ramiro",
      date: "2026-06-16",
      currency: "EUR",
      items: [
        { name: "Gambas al ajillo", quantity: 2, price: "38.00" },
        { name: "Carabineiro", quantity: 1, price: "42.50" },
        { name: partial ? null : "Amêijoas à Bulhão Pato", quantity: 1, price: "24.00" },
        { name: "Prego no pão", quantity: 4, price: "18.00" },
        { name: "Alvarinho, bottle", quantity: 1, price: "28.00" },
        { name: "Imperial (beer)", quantity: 3, price: "7.50" },
        { name: "Pão e manteiga", quantity: 1, price: "4.20" },
      ],
      subtotal: "162.20",
      tax: "8.95",
      tip: "16.25",
      total: partial ? null : "187.40",
    },
  };
}
