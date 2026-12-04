import { InputError } from "../../../lib/reconciliation/input-error.ts";
import { reconcile } from "../../../lib/reconciliation/engine.ts";
import { reconcileSample } from "../../../lib/reconciliation/sample.ts";

export const runtime = "nodejs";
const maxLength = 1_000_000;

export async function GET(request?: Request) {
  try {
    return Response.json(await reconcileSample(undefined, request && new URL(request.url).searchParams.get("include") === "source"));
  } catch {
    return Response.json({ error: "Data contoh gagal dimuat. Periksa berkas di folder internship_challenge atau data_sintetis, atau unggah berkas sendiri." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const raw = await request.text();
    if (raw.length > 2 * maxLength) throw new InputError("Ukuran gabungan input terlalu besar.");
    const body = JSON.parse(raw);
    if (!body || typeof body.csv !== "string" || typeof body.log !== "string") {
      throw new InputError("CSV dan log harus berupa teks.");
    }
    if (body.csv.length > maxLength || body.log.length > maxLength) throw new InputError("Ukuran tiap input maksimal satu juta karakter.");
    return Response.json(reconcile(body.csv, body.log, undefined, new URL(request.url).searchParams.get("include") === "source"));
  } catch (error) {
    if (error instanceof InputError || error instanceof SyntaxError) {
      return Response.json({ error: error instanceof InputError ? error.message : "Input JSON tidak dapat dibaca." }, { status: 400 });
    }
    return Response.json({ error: "Rekonsiliasi gagal." }, { status: 500 });
  }
}
