// The certificate that encrypts online games. No authority signs it: the invitation
// carries its fingerprint, which is how a friend's game knows it reached the right PC.
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign, X509Certificate } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

const der = (type, ...parts) => {
  const body = Buffer.concat(parts);
  const size = body.length < 128 ? [body.length] : body.length < 256 ? [0x81, body.length] : [0x82, body.length >> 8, body.length & 255];
  return Buffer.concat([Buffer.from([type, ...size]), body]);
};
const ECDSA_SHA256 = der(0x30, Buffer.from("06082a8648ce3d040302", "hex"));
const NAME = der(0x30, der(0x31, der(0x30, Buffer.from("0603550403", "hex"), der(0x0c, Buffer.from("My Heroes")))));

function createCertificate(privateKey) {
  const serial = randomBytes(16);
  serial[0] = (serial[0] & 0x7f) | 0x40;
  const content = der(0x30,
    der(0xa0, der(0x02, Buffer.from([2]))),
    der(0x02, serial), ECDSA_SHA256, NAME,
    der(0x30, der(0x17, Buffer.from("250101000000Z")), der(0x17, Buffer.from("491231235959Z"))),
    NAME, createPublicKey(privateKey).export({ type: "spki", format: "der" }));
  const signature = sign("sha256", content, privateKey);
  return new X509Certificate(der(0x30, content, ECDSA_SHA256, der(0x03, Buffer.from([0]), signature))).toString();
}

export const fingerprintOf = (certificate) => createHash("sha256").update(new X509Certificate(certificate).raw).digest("base64url");

/** Kept from one start to the next, so that a link stays valid. */
export async function loadCertificate(dataDir) {
  const file = join(dataDir, "friends-key.pem");
  const saved = await readFile(file, "utf8").catch(() => null);
  try {
    if (saved) {
      const cert = /-----BEGIN CERTIFICATE-----[\s\S]+$/.exec(saved)[0];
      if (new X509Certificate(cert).checkPrivateKey(createPrivateKey(saved))) return { key: saved, cert, fingerprint: fingerprintOf(cert) };
    }
  } catch { /* Damaged: a new one replaces it. */ }
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const key = privateKey.export({ type: "pkcs8", format: "pem" });
  const cert = createCertificate(privateKey);
  await writeFile(`${file}.tmp`, key + cert, { mode: 0o600 });
  await rename(`${file}.tmp`, file);
  return { key, cert, fingerprint: fingerprintOf(cert) };
}
