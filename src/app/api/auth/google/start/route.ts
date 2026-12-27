import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import {
  GOOGLE_OAUTH_STATE_COOKIE,
  getGoogleRedirectUri,
  getPublicOrigin,
  isGoogleOAuthConfigured,
  signOAuthStateToken,
} from "@/lib/google-oauth";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "register" ? "register" : "login";
  const rawPlan = url.searchParams.get("plan") || "EMPRENDEDOR";
  const plan = ["EMPRENDEDOR", "PROFESIONAL", "EMPRESARIAL"].includes(rawPlan)
    ? rawPlan
    : "EMPRENDEDOR";
  const origin = getPublicOrigin(request);

  if (!isGoogleOAuthConfigured()) {
    const dest = mode === "register" ? "/registro" : "/login";
    return NextResponse.redirect(
      `${origin}${dest}?googleError=not_configured`
    );
  }

  const nonce = randomBytes(24).toString("hex");
  const stateToken = await signOAuthStateToken({ nonce, mode, plan });
  const redirectUri = getGoogleRedirectUri(request);

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!.trim());
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", nonce);
  authUrl.searchParams.set("prompt", "select_account");

  const response = NextResponse.redirect(authUrl.toString());
  response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, stateToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 600,
  });
  return response;
}
