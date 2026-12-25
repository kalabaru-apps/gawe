// JWK <-> PEM for RSA and EC keys. Key import/export goes through crypto.subtle; PKCS#1 wrapping is done here with the DER helpers.
import { toPem, fromPem } from './pem.ts'
import { parseDer, derTlv, encodeOid, decodeOid, decodeBitString } from './asn1.ts'

export type KeyKind = 'public' | 'private'
export type PemFormat = 'spki' | 'pkcs8' | 'pkcs1'

const RSA_OID = '1.2.840.113549.1.1.1'
const EC_OID = '1.2.840.10045.2.1'
const CURVE_BY_OID: Record<string, string> = { '1.2.840.10045.3.1.7': 'P-256', '1.3.132.0.34': 'P-384', '1.3.132.0.35': 'P-521' }

const rsaAlgId = () => derTlv(0x30, encodeOid(RSA_OID), Uint8Array.of(0x05, 0x00))

/** SPKI wrapper around a PKCS#1 RSAPublicKey. */
export function pkcs1PublicToSpki(pkcs1: Uint8Array): Uint8Array {
  return derTlv(0x30, rsaAlgId(), derTlv(0x03, Uint8Array.of(0x00), pkcs1))
}

/** PKCS#1 RSAPublicKey inside an SPKI. Throws when the key is not RSA. */
export function spkiToPkcs1(spki: Uint8Array): Uint8Array {
  const top = parseDer(spki)
  if (decodeOid(top.children[0].children[0].value) !== RSA_OID) throw new Error('This public key is not RSA.')
  return decodeBitString(top.children[1].value)
}

/** PKCS#8 PrivateKeyInfo wrapper around a PKCS#1 RSAPrivateKey. */
export function pkcs1PrivateToPkcs8(pkcs1: Uint8Array): Uint8Array {
  return derTlv(0x30, Uint8Array.of(0x02, 0x01, 0x00), rsaAlgId(), derTlv(0x04, pkcs1))
}

/** PKCS#1 RSAPrivateKey from a PKCS#8 wrapper. Throws when the key is not RSA. */
export function pkcs8ToPkcs1(pkcs8: Uint8Array): Uint8Array {
  const top = parseDer(pkcs8)
  if (decodeOid(top.children[1].children[0].value) !== RSA_OID) throw new Error('This private key is not RSA.')
  return top.children[2].value
}

/** Strip JWK members that would make importKey reject a key for a different algorithm than we ask for. */
function cleanJwk(jwk: JsonWebKey): JsonWebKey {
  const out: JsonWebKey = { ...jwk }
  delete out.alg
  delete out.key_ops
  delete out.ext
  return out
}

function algFor(jwk: JsonWebKey): { name: string; hash?: string; namedCurve?: string } {
  if (jwk.kty === 'RSA') return { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
  if (jwk.kty === 'EC') {
    if (!jwk.crv || !['P-256', 'P-384', 'P-521'].includes(jwk.crv)) throw new Error(`Unsupported EC curve: ${jwk.crv ?? 'none'}.`)
    return { name: 'ECDSA', namedCurve: jwk.crv }
  }
  throw new Error(`Unsupported key type: ${jwk.kty ?? 'none'}. Only RSA and EC are supported.`)
}

export interface PemOut { pem: string; label: string }

/** Convert a JWK to PEM. format: spki or pkcs8 (default), or pkcs1 for RSA keys. */
export async function jwkToPem(jwk: JsonWebKey, kind: KeyKind, format: PemFormat = kind === 'public' ? 'spki' : 'pkcs8'): Promise<PemOut> {
  if (kind === 'private' && !jwk.d) throw new Error('This JWK has no private value "d". Choose Public key, or paste a private JWK.')
  if (kind === 'public' && jwk.kty === 'EC' && !(jwk.x && jwk.y)) throw new Error('EC JWK needs x and y.')
  if (format === 'pkcs1' && jwk.kty !== 'RSA') throw new Error('PKCS#1 is only defined for RSA keys.')
  const algo = algFor(jwk)
  const key = await crypto.subtle.importKey('jwk', cleanJwk(jwk), algo, true, kind === 'public' ? ['verify'] : ['sign'])
  const pub = kind === 'public'
  if (format === 'pkcs1') {
    if (pub) {
      const spki = new Uint8Array(await crypto.subtle.exportKey('spki', key))
      return { pem: toPem('RSA PUBLIC KEY', spkiToPkcs1(spki)), label: 'RSA PUBLIC KEY' }
    }
    const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', key))
    return { pem: toPem('RSA PRIVATE KEY', pkcs8ToPkcs1(pkcs8)), label: 'RSA PRIVATE KEY' }
  }
  const der = new Uint8Array(await crypto.subtle.exportKey(pub ? 'spki' : 'pkcs8', key))
  const label = pub ? 'PUBLIC KEY' : 'PRIVATE KEY'
  return { pem: toPem(label, der), label }
}

export interface JwkOut { jwk: JsonWebKey; kind: KeyKind; keyType: 'RSA' | 'EC' }

/** Convert the first supported PEM block in the text to a JWK. Accepts PUBLIC KEY, RSA PUBLIC KEY, PRIVATE KEY, RSA PRIVATE KEY. */
export async function pemToJwk(text: string): Promise<JwkOut> {
  const blocks = fromPem(text)
  if (blocks.length === 0) throw new Error('No PEM block found. It should start with -----BEGIN.')
  const block = blocks[0]
  let der: Uint8Array
  let kind: KeyKind
  if (block.label === 'PUBLIC KEY') { der = block.der; kind = 'public' }
  else if (block.label === 'RSA PUBLIC KEY') { der = pkcs1PublicToSpki(block.der); kind = 'public' }
  else if (block.label === 'PRIVATE KEY') { der = block.der; kind = 'private' }
  else if (block.label === 'RSA PRIVATE KEY') { der = pkcs1PrivateToPkcs8(block.der); kind = 'private' }
  else throw new Error(`Unsupported PEM type: ${block.label}. Use PUBLIC KEY, RSA PUBLIC KEY, PRIVATE KEY or RSA PRIVATE KEY.`)

  const spkiOrPkcs8 = parseDer(der)
  const oid = decodeOid(spkiOrPkcs8.children[kind === 'public' ? 0 : 1].children[0].value)
  let algo: { name: string; hash?: string; namedCurve?: string }
  let keyType: 'RSA' | 'EC'
  if (oid === RSA_OID) {
    algo = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
    keyType = 'RSA'
  } else if (oid === EC_OID) {
    const curveNode = spkiOrPkcs8.children[kind === 'public' ? 0 : 1].children[1]
    const curve = curveNode ? CURVE_BY_OID[decodeOid(curveNode.value)] : undefined
    if (!curve) throw new Error('Unsupported EC curve. Use P-256, P-384 or P-521.')
    algo = { name: 'ECDSA', namedCurve: curve }
    keyType = 'EC'
  } else {
    throw new Error('Unsupported key algorithm. Only RSA and EC are supported.')
  }
  const key = await crypto.subtle.importKey(
    kind === 'public' ? 'spki' : 'pkcs8', der as BufferSource, algo, true, kind === 'public' ? ['verify'] : ['sign'],
  )
  const jwk = cleanJwk(await crypto.subtle.exportKey('jwk', key))
  return { jwk, kind, keyType }
}
