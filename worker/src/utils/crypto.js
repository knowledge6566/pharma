
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const CURRENT_ITERATIONS = 100000;
const SUPPORTED_ITERATIONS = [100000, 120000];

async function secretFingerprint(secret) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(secret)
  );
  return Array.from(new Uint8Array(digest).slice(0, 6))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}


function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}

async function derivePasswordHash(password, salt, iterations) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations,
      hash: "SHA-256"
    },
    key,
    256
  );

  return new Uint8Array(bits);
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iterations = CURRENT_ITERATIONS;

  const hash = await derivePasswordHash(password, salt, iterations);

  return `pbkdf2$${iterations}$${toBase64Url(salt)}$${toBase64Url(hash)}`;
}

export async function verifyPassword(password, storedHash) {
  try {
    const [algorithm, iterationsText, saltText, hashText] =
      storedHash.split("$");

    const iterations = Number(iterationsText);

    if (
      algorithm !== "pbkdf2" ||
      !SUPPORTED_ITERATIONS.includes(iterations) ||
      !saltText ||
      !hashText
    ) {
      return false;
    }

    const salt = fromBase64Url(saltText);
    const expected = fromBase64Url(hashText);

    const actual = await derivePasswordHash(password, salt, iterations);

    if (actual.length !== expected.length) return false;

    let difference = 0;

    for (let i = 0; i < actual.length; i++) {
      difference |= actual[i] ^ expected[i];
    }

    return difference === 0;
  } catch {
    return false;
  }
}

export async function createToken(user, secret) {
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must contain at least 32 characters.");
  }

  console.log("JWT DEBUG: token signing", {
    fingerprint: await secretFingerprint(secret),
    secretLength: secret.length
  });

  const now = Math.floor(Date.now() / 1000);

  const header = { alg: "HS256", typ: "JWT" };

  const payload = {
    sub: user.id,
    role: user.role,
    iat: now,
    exp: now + 7 * 24 * 60 * 60
  };

  const unsigned =
    `${toBase64Url(encoder.encode(JSON.stringify(header)))}.` +
    `${toBase64Url(encoder.encode(JSON.stringify(payload)))}`;

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(unsigned)
  );

  return `${unsigned}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function verifyToken(token, secret) {
  try {
    if (!secret || secret.length < 32) return null;

    console.log("JWT DEBUG: token verification", {
      fingerprint: await secretFingerprint(secret),
      secretLength: secret.length
    });

    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const [headerPart, payloadPart, signaturePart] = parts;

    const header = JSON.parse(decoder.decode(fromBase64Url(headerPart)));

    if (header.alg !== "HS256" || header.typ !== "JWT") return null;

    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(signaturePart),
      encoder.encode(`${headerPart}.${payloadPart}`)
    );

    if (!valid) {
      console.error("JWT DEBUG: HMAC signature mismatch");
      return null;
    }

    console.log("JWT DEBUG: HMAC signature valid");

    const payload = JSON.parse(decoder.decode(fromBase64Url(payloadPart)));
    const now = Math.floor(Date.now() / 1000);

    if (!payload.sub || !payload.exp || payload.exp <= now) return null;

    return payload;
  } catch (error) {
    console.error("JWT DEBUG: verification exception", error?.name);
    return null;
  }
}
