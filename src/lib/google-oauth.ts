import { SignJWT, jwtVerify } from "jose";

export const GOOGLE_OAUTH_STATE_COOKIE = "yobpos_google_oauth_state";
export const GOOGLE_SIGNUP_COOKIE = "yobpos_google_signup";
export const GOOGLE_OAUTH_ONLY_PASSWORD_SENTINEL = "GOOGLE_OAUTH_ONLY";

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET || "yobpos-local-dev-secret-change-in-production-cr-2026";
  return new TextEncoder().encode(secret);
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function getPublicOrigin(request: Request): string {
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (forwardedHost) {
    const proto = forwardedProto || "https";
    return `${proto}://${forwardedHost}`;
  }
  return new URL(request.url).origin;
}

export function getGoogleRedirectUri(request: Request): string {
  const override = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (override) return override;
  return `${getPublicOrigin(request)}/api/auth/google/callback`;
}

export interface GoogleOAuthStatePayload {
  nonce: string;
  mode: "login" | "register";
  plan: string;
}

export async function signOAuthStateToken(
  payload: GoogleOAuthStatePayload
): Promise<string> {
  return new SignJWT({
    nonce: payload.nonce,
    mode: payload.mode,
    plan: payload.plan,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(getSecretKey());
}

export async function verifyOAuthStateToken(
  token: string
): Promise<GoogleOAuthStatePayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (
      typeof payload.nonce === "string" &&
      (payload.mode === "login" || payload.mode === "register") &&
      typeof payload.plan === "string"
    ) {
      return {
        nonce: payload.nonce,
        mode: payload.mode,
        plan: payload.plan,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export interface GoogleSignupPayload {
  googleSub: string;
  email: string;
  name: string;
  picture: string;
}

export async function signGoogleSignupToken(
  payload: GoogleSignupPayload
): Promise<string> {
  return new SignJWT({
    googleSub: payload.googleSub,
    email: payload.email,
    name: payload.name,
    picture: payload.picture,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(getSecretKey());
}

export async function verifyGoogleSignupToken(
  token: string
): Promise<GoogleSignupPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (
      typeof payload.googleSub === "string" &&
      typeof payload.email === "string" &&
      typeof payload.name === "string"
    ) {
      return {
        googleSub: payload.googleSub,
        email: payload.email,
        name: payload.name,
        picture: typeof payload.picture === "string" ? payload.picture : "",
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function getGoogleErrorMessage(code: string | null): string {
  switch (code) {
    case "not_configured":
      return "El acceso con Google (Gmail) aún no está configurado en este entorno. Agrega GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en Vercel.";
    case "oauth_denied":
      return "Cancelaste el inicio de sesión con Google.";
    case "state_mismatch":
      return "La verificación de seguridad con Google expiró. Intenta nuevamente.";
    case "email_unverified":
      return "Tu cuenta de Gmail no tiene el correo electrónico verificado en Google.";
    case "account_disabled":
      return "Tu usuario se encuentra desactivado. Contacta al administrador.";
    case "oauth_failed":
      return "No se pudo completar la autenticación con Google. Intenta de nuevo.";
    default:
      return "";
  }
}
