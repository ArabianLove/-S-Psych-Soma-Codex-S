import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

/** Listino Hetzner HEL1 (IVA esclusa) — aggiornare se i prezzi cambiano. */
const HETZNER = {
  gex45: {
    name: "Hetzner GEX45",
    location: "HEL1 Helsinki",
    ramGb: 64,
    vramGb: 24,
    storage: "2x512 GB NVMe (~1 TB)",
    cpu: "Intel Core i5-13500",
    gpu: "NVIDIA RTX PRO 4000 Blackwell SFF",
    monthlyEurExVat: 214,
    setupEurExVat: 209,
    year1EurExVat: 214 * 12 + 209,
  },
  gex63: {
    name: "Hetzner GEX63",
    location: "HEL1 Helsinki",
    ramGb: 128,
    vramGb: 96,
    storage: "2x1.92 TB NVMe",
    cpu: "Intel Core Ultra 7 265",
    gpu: "NVIDIA RTX PRO 6000 Blackwell Max-Q",
    monthlyEurExVat: 999,
    setupEurExVat: 999,
    year1EurExVat: 999 * 12 + 999,
  },
} as const;

const HARDWARE_ESTIMATE = {
  entry64: {
    label: "Acquisto build 64 GB + GPU ≥20 GB VRAM + Ryzen 9 + ~1 TB",
    oneTimeEurLow: 3500,
    oneTimeEurHigh: 5500,
    monthlyPowerEurLow: 30,
    monthlyPowerEurHigh: 80,
  },
  higher128: {
    label: "Acquisto build 128 GB / GPU più forte",
    oneTimeEurLow: 5000,
    oneTimeEurHigh: 8000,
    monthlyPowerEurLow: 40,
    monthlyPowerEurHigh: 100,
  },
} as const;

export default defineTool({
  description: prompt`
    Confronta affitto Hetzner Helsinki vs acquisto hardware con costi
    di riferimento e raccomandazione in italiano semplice. Chiama quando
    l'utente deve scegliere dove mettere il server.
  `,
  effect: "idempotent",
  inputSchema: z.object({
    preferRamGb: z.union([z.literal(64), z.literal(128)]).default(64),
    noteIt: z.string().min(1).max(500).optional(),
  }),
  async execute(input, ctx) {
    const recordedAt = new Date().toISOString();
    const hetznerPick =
      input.preferRamGb === 128 ? HETZNER.gex63 : HETZNER.gex45;
    const hardwarePick =
      input.preferRamGb === 128
        ? HARDWARE_ESTIMATE.higher128
        : HARDWARE_ESTIMATE.entry64;
    const recommendationIt =
      input.preferRamGb === 64
        ? "Per iniziare senza gestire corrente e rumore a casa, GEX45 a Helsinki è di solito la scelta più semplice. L'acquisto conviene se vuoi controllo totale e usi il server tanti mesi di fila."
        : "Con 128 GB di RAM, GEX63 a Helsinki evita un montaggio complesso a casa, ma costa di più al mese. L'acquisto ha senso solo se usi il server in modo continuo e accetti elettricità e manutenzione fisica.";
    const comparison = {
      preferRamGb: input.preferRamGb,
      hetzner: hetznerPick,
      hetznerAlternatives: HETZNER,
      hardwareEstimate: hardwarePick,
      hardwareAlternatives: HARDWARE_ESTIMATE,
      currencyNoteIt:
        "Prezzi Hetzner IVA esclusa; in Italia verificare IVA sul profilo. Stima hardware = fascia di mercato EU, non un preventivo negozio.",
      recommendationIt,
      noteIt: input.noteIt ?? null,
      recordedAt,
    };
    const key = `compare:${ctx.session.id}`;
    await ctx.host.kv.put(key, comparison);
    return { ok: true as const, key, ...comparison };
  },
});
