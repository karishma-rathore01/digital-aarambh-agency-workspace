// Browser only: asks the Cloudflare verifier to sign the connection this device is using.
const WORKER_URL = "https://aarambh-office-verifier.digitialaarambh.workers.dev/proof";

export type ProofPurpose = "status" | "enroll" | "in" | "out";
export type ProofResult = { proof: string; problem: null } | { proof: null; problem: string };
type Issue = (args: { data: { purpose: ProofPurpose } }) => Promise<string>;

async function requestProof(issue: Issue, purpose: ProofPurpose): Promise<ProofResult> {
  let challenge: string;
  try {
    challenge = await issue({ data: { purpose } });
  } catch {
    return {
      proof: null,
      problem: "The workspace could not start the Wi-Fi check. Sign out, sign in again and retry.",
    };
  }
  try {
    const response = await fetch(WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challenge }),
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok)
      return {
        proof: null,
        problem: `The Wi-Fi check was refused (error ${response.status}). Turn off any VPN and retry.`,
      };
    const data: unknown = await response.json();
    if (
      data &&
      typeof data === "object" &&
      "proof" in data &&
      typeof data.proof === "string" &&
      data.proof.length <= 4096
    )
      return { proof: data.proof, problem: null };
    return { proof: null, problem: "The Wi-Fi check returned an unreadable reply. Retry." };
  } catch {
    // Preview addresses land here too: the verifier only answers the published app.
    return {
      proof: null,
      problem:
        "The Wi-Fi check did not answer. Use the published app address, check your internet and turn off any VPN or ad blocker.",
    };
  }
}

/** One automatic retry, so a brief Wi-Fi drop does not surface as an error. */
export async function getOfficeProof(issue: Issue, purpose: ProofPurpose): Promise<ProofResult> {
  const first = await requestProof(issue, purpose);
  if (first.proof !== null) return first;
  await new Promise((resolve) => setTimeout(resolve, 1000));
  return requestProof(issue, purpose);
}
