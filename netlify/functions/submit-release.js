import { getDatabase } from "@netlify/database";
import { getStore } from "@netlify/blobs";

const json = (body, status) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// Whole years between a YYYY-MM-DD birth date and today (UTC), or null if invalid.
function ageFromDob(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  const dob = new Date(Date.UTC(y, mo - 1, d));
  if (dob.getUTCFullYear() !== y || dob.getUTCMonth() !== mo - 1 || dob.getUTCDate() !== d) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - y;
  const nm = now.getUTCMonth() + 1, nd = now.getUTCDate();
  if (nm < mo || (nm === mo && nd < d)) age--;
  return age;
}

export default async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405 });
  }

  try {
    const form = await req.formData();

    if ((form.get("company") || "").toString().trim() !== "") {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }

    const fullName = (form.get("fullName") || "").toString().trim();
    const email = (form.get("email") || "").toString().trim();
    const phone = (form.get("phone") || "").toString().trim();
    const handle = (form.get("handle") || "").toString().trim();
    const context = (form.get("context") || "").toString().trim();
    const releaseAgree = form.get("releaseAgree");
    const signatureFile = form.get("signature");
    const dateOfBirth = (form.get("dateOfBirth") || "").toString().trim();

    if (!fullName || !email || !releaseAgree || !signatureFile || signatureFile.size === 0) {
      return json({ error: "Please fill in all required fields and sign before submitting." }, 400);
    }

    // The client may say the signer is 18+, but the minor check is done here from the DOB.
    const age = ageFromDob(dateOfBirth);
    if (age === null || age < 0 || age > 125) {
      return json({ error: "Please enter a valid date of birth." }, 400);
    }
    const isMinor = age < 18;

    let guardianName = null, guardianRelationship = null, guardianFile = null;
    if (isMinor) {
      guardianName = (form.get("guardianName") || "").toString().trim();
      guardianRelationship = (form.get("guardianRelationship") || "").toString().trim();
      guardianFile = form.get("guardianSignature");
      if (!guardianName || !guardianRelationship || !form.get("guardianAgree") ||
          !guardianFile || typeof guardianFile === "string" || guardianFile.size === 0) {
        return json({ error: "Because the signer is under 18, a parent or legal guardian must fill in their details and sign." }, 400);
      }
    }

    const store = getStore("media");
    const signatureKey = `signatures/${Date.now()}-${crypto.randomUUID()}.png`;
    await store.set(signatureKey, await signatureFile.arrayBuffer(), {
      metadata: { contentType: "image/png" }
    });

    let guardianSignatureKey = null;
    if (isMinor) {
      guardianSignatureKey = `signatures/${Date.now()}-${crypto.randomUUID()}-guardian.png`;
      await store.set(guardianSignatureKey, await guardianFile.arrayBuffer(), {
        metadata: { contentType: "image/png" }
      });
    }

    const db = getDatabase();
    await db.sql`
      INSERT INTO releases
        (full_name, email, phone, handle, context, signature_key,
         date_of_birth, is_minor, guardian_name, guardian_relationship, guardian_signature_key)
      VALUES
        (${fullName}, ${email}, ${phone}, ${handle}, ${context}, ${signatureKey},
         ${dateOfBirth}, ${isMinor}, ${guardianName}, ${guardianRelationship}, ${guardianSignatureKey})
    `;

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    console.error("submit-release error", err);
    return new Response(JSON.stringify({ error: "Something went wrong. Please try again." }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
};
