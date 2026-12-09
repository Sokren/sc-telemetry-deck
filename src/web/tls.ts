// SPDX-License-Identifier: MPL-2.0
// @peculiar/x509 uses tsyringe, which needs this polyfill before it loads.
import "reflect-metadata";
import * as x509 from "@peculiar/x509";
import * as asn1 from "@peculiar/asn1-x509";
import { AsnConvert } from "@peculiar/asn1-schema";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import tls from "node:tls";

/**
 * Certificates for the local network (tablet, phone): a local certificate authority made once, and a server
 * certificate it signs for the PC's addresses. Without installing the authority on the device, the browser warns
 * once but the traffic is encrypted; with it installed, no warning and nobody can stand in for the PC.
 * A player with their own PKI (OpenBao, Vault, step-ca…) can give their own certificate instead (`loadCustomTls`).
 */

export type TlsHosts = { ips: string[]; names: string[] };
export type TlsMaterial = {
	cert: string;
	key: string;
	/** Local authority (PEM), to install on a device; absent with a custom certificate. */
	ca?: string;
	custom: boolean;
};

const ALG = { name: "ECDSA", namedCurve: "P-256", hash: "SHA-256" } as const;
const DAY = 86_400_000;
/**
 * Authority valid one year: a lost or copied authority stops working within a year. Made again 30 days before its
 * end; devices must then install the new one (the page says so, see `caValidTo`).
 */
export const CA_DAYS = 365;
const CA_RENEW_BEFORE_DAYS = 30;
/**
 * Server certificate valid one year, never beyond its authority: a device that only accepted the browser warning
 * (authority not installed) sees it again at most once a year. Made again on its own when an address changes.
 */
export const SERVER_DAYS = 365;
const RENEW_BEFORE_DAYS = 10;

/**
 * The authority may only sign for private network addresses and `localhost` (name constraints, critical): even if
 * its key were stolen, a device that installed it could not be fooled on any other site. IPv6 is excluded.
 */
const PERMITTED_IPS = ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "127.0.0.0/8"];
const PERMITTED_NAMES = ["localhost"];
const NAME_CONSTRAINTS_OID = asn1.id_ce_nameConstraints;

function nameConstraints(): x509.Extension {
	const subtree = (name: Partial<asn1.GeneralName>) => new asn1.GeneralSubtree({ base: new asn1.GeneralName(name) });
	const value = new asn1.NameConstraints({
		permittedSubtrees: new asn1.GeneralSubtrees([
			...PERMITTED_IPS.map((iPAddress) => subtree({ iPAddress })),
			...PERMITTED_NAMES.map((dNSName) => subtree({ dNSName })),
		]),
		excludedSubtrees: new asn1.GeneralSubtrees([subtree({ iPAddress: "::/0" })]),
	});
	return new x509.Extension(NAME_CONSTRAINTS_OID, true, AsnConvert.serialize(value));
}

/** Authority made before the name constraints: made again (devices must install the new one). */
function constrained(caPem: string): boolean {
	try {
		return new x509.X509Certificate(caPem).getExtension(NAME_CONSTRAINTS_OID) !== null;
	} catch {
		return false;
	}
}

/**
 * TLS options of the local network server: TLS 1.3 only, and a hybrid post-quantum key exchange first
 * (X25519 + ML-KEM-768: recorded traffic stays private even against a future quantum computer), classic curves
 * after it for devices that do not offer it. An older OpenSSL without ML-KEM keeps its default curves.
 */
export function serverTlsOptions(): Pick<tls.SecureContextOptions, "minVersion" | "ecdhCurve"> {
	const hybrid = "X25519MLKEM768:X25519:P-256";
	try {
		tls.createSecureContext({ ecdhCurve: hybrid });
		return { minVersion: "TLSv1.3", ecdhCurve: hybrid };
	} catch {
		return { minVersion: "TLSv1.3" };
	}
}

const FILES = { caCert: "ca.crt", caKey: "ca.key", cert: "server.crt", key: "server.key" } as const;

/** Positive random serial number (first bit clear). */
function serial(): string {
	const bytes = crypto.randomBytes(16);
	bytes[0] &= 0x7f;
	return bytes.toString("hex");
}

function write(file: string, text: string): void {
	fs.writeFileSync(file, text, { mode: 0o600 });
}

function read(file: string): string | undefined {
	try {
		return fs.readFileSync(file, "utf-8");
	} catch {
		return undefined;
	}
}

async function exportKey(key: crypto.webcrypto.CryptoKey): Promise<string> {
	return x509.PemConverter.encode(await crypto.webcrypto.subtle.exportKey("pkcs8", key), "PRIVATE KEY");
}

async function importKey(pem: string): Promise<crypto.webcrypto.CryptoKey> {
	const der = x509.PemConverter.decodeFirst(pem);
	return crypto.webcrypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
}

/** Does this server certificate still fit: signed by the authority, covers every address, not about to expire? */
export function certificateFits(certPem: string, caPem: string, hosts: TlsHosts, now = new Date()): boolean {
	try {
		const cert = new crypto.X509Certificate(certPem);
		const ca = new crypto.X509Certificate(caPem);
		if (!cert.checkIssued(ca) || !cert.verify(ca.publicKey)) return false;
		if (new Date(cert.validTo).getTime() - now.getTime() < RENEW_BEFORE_DAYS * DAY) return false;
		return hosts.ips.every((ip) => cert.checkIP(ip) === ip) && hosts.names.every((n) => cert.checkHost(n) !== undefined);
	} catch {
		return false;
	}
}

async function createAuthority(now: Date, name: string): Promise<{ cert: string; key: string }> {
	const keys = await crypto.webcrypto.subtle.generateKey(ALG, true, ["sign", "verify"]);
	const cert = await x509.X509CertificateGenerator.createSelfSigned({
		serialNumber: serial(),
		name: `CN=SC Telemetry Deck local CA (${name}), O=SC Telemetry Deck`,
		notBefore: new Date(now.getTime() - DAY),
		notAfter: new Date(now.getTime() + CA_DAYS * DAY),
		keys,
		signingAlgorithm: ALG,
		extensions: [
			new x509.BasicConstraintsExtension(true, 0, true),
			new x509.KeyUsagesExtension(x509.KeyUsageFlags.keyCertSign | x509.KeyUsageFlags.cRLSign, true),
			nameConstraints(),
			await x509.SubjectKeyIdentifierExtension.create(keys.publicKey),
		],
	});
	return { cert: cert.toString("pem"), key: await exportKey(keys.privateKey) };
}

async function createServerCert(caPem: string, caKeyPem: string, hosts: TlsHosts, now: Date): Promise<{ cert: string; key: string }> {
	const ca = new x509.X509Certificate(caPem);
	const caKey = await importKey(caKeyPem);
	const keys = await crypto.webcrypto.subtle.generateKey(ALG, true, ["sign", "verify"]);
	const cert = await x509.X509CertificateGenerator.create({
		serialNumber: serial(),
		subject: "CN=SC Telemetry Deck, O=SC Telemetry Deck",
		issuer: ca.subject,
		notBefore: new Date(now.getTime() - DAY),
		// Never beyond the authority's own end.
		notAfter: new Date(Math.min(now.getTime() + SERVER_DAYS * DAY, ca.notAfter.getTime())),
		publicKey: keys.publicKey,
		signingKey: caKey,
		signingAlgorithm: ALG,
		extensions: [
			new x509.BasicConstraintsExtension(false, undefined, true),
			new x509.KeyUsagesExtension(x509.KeyUsageFlags.digitalSignature, true),
			new x509.ExtendedKeyUsageExtension([x509.ExtendedKeyUsage.serverAuth]),
			new x509.SubjectAlternativeNameExtension([
				...hosts.names.map((value) => ({ type: "dns" as const, value })),
				...hosts.ips.map((value) => ({ type: "ip" as const, value })),
			]),
			await x509.SubjectKeyIdentifierExtension.create(keys.publicKey),
			await x509.AuthorityKeyIdentifierExtension.create(await ca.publicKey.export()),
		],
	});
	return { cert: cert.toString("pem"), key: await exportKey(keys.privateKey) };
}

/** End of the authority (ISO date), to tell the player when devices must install a new one. */
export function caValidTo(caPem: string): string {
	return new Date(new crypto.X509Certificate(caPem).validTo).toISOString();
}

/** The authority ends within 30 days (or has ended). */
function caEndsSoon(caPem: string, now: Date): boolean {
	try {
		return new Date(new crypto.X509Certificate(caPem).validTo).getTime() - now.getTime() < CA_RENEW_BEFORE_DAYS * DAY;
	} catch {
		return true;
	}
}

/**
 * Authority and server certificate in `dir`: the authority is kept (installed on devices) until 30 days before its
 * end; the server certificate is made again when an address is missing, the authority changed, or it ends within
 * 10 days.
 */
export async function ensureTls(dir: string, hosts: TlsHosts, now = new Date()): Promise<TlsMaterial & { regenerated: boolean }> {
	fs.mkdirSync(dir, { recursive: true });
	const file = (name: string) => path.join(dir, name);
	let caCert = read(file(FILES.caCert));
	let caKey = read(file(FILES.caKey));
	if (!caCert || !caKey || !constrained(caCert) || caEndsSoon(caCert, now)) {
		({ cert: caCert, key: caKey } = await createAuthority(now, os.hostname()));
		write(file(FILES.caKey), caKey);
		write(file(FILES.caCert), caCert);
	}
	const cert = read(file(FILES.cert));
	const key = read(file(FILES.key));
	if (cert && key && certificateFits(cert, caCert, hosts, now)) return { cert, key, ca: caCert, custom: false, regenerated: false };
	const made = await createServerCert(caCert, caKey, hosts, now);
	write(file(FILES.key), made.key);
	write(file(FILES.cert), made.cert);
	return { ...made, ca: caCert, custom: false, regenerated: true };
}

export type CustomTlsProblem = "unreadable" | "key_mismatch" | "expired";

/**
 * The player's own certificate and key (PEM files). The chain may follow the certificate in the same file.
 * `missing`: addresses the certificate does not cover (the device will warn for them).
 */
export function loadCustomTls(
	certFile: string,
	keyFile: string,
	hosts: TlsHosts,
	now = new Date(),
): (TlsMaterial & { missing: string[] }) | { problem: CustomTlsProblem } {
	let cert: string;
	let key: string;
	let parsed: crypto.X509Certificate;
	try {
		cert = fs.readFileSync(certFile, "utf-8");
		key = fs.readFileSync(keyFile, "utf-8");
		parsed = new crypto.X509Certificate(cert);
	} catch {
		return { problem: "unreadable" };
	}
	try {
		if (!parsed.checkPrivateKey(crypto.createPrivateKey(key))) return { problem: "key_mismatch" };
	} catch {
		return { problem: "unreadable" };
	}
	if (new Date(parsed.validTo).getTime() <= now.getTime()) return { problem: "expired" };
	const missing = [...hosts.ips.filter((ip) => parsed.checkIP(ip) !== ip), ...hosts.names.filter((n) => parsed.checkHost(n) === undefined)];
	return { cert, key, custom: true, missing };
}

/** The authority in DER, the form phones install most easily. */
export function caDer(caPem: string): Buffer {
	return Buffer.from(x509.PemConverter.decodeFirst(caPem));
}
