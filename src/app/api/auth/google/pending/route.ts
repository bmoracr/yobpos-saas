import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  GOOGLE_SIGNUP_COOKIE,
  isGoogleOAuthConfigured,
  verifyGoogleSignupToken,
} from "@/lib/google-oauth";

export async function GET() {
  const cookieStore = await cookies();
  const raw = cookieStore.get(GOOGLE_SIGNUP_COOKIE)?.value;
  const verified = raw ? await verifyGoogleSignupToken(raw) : null;

  return NextResponse.json({
    configured: isGoogleOAuthConfigured(),
    pending: verified
      ? {
          email: verified.email,
          name: verified.name,
          picture: verified.picture,
        }
      : null,
  });
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(GOOGLE_SIGNUP_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
  return response;
}
