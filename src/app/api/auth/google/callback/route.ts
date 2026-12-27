import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { getDefaultRouteForRole } from "@/lib/rbac";
import {
  isPlatformAdmin,
  isTenantOperationallyBlocked,
} from "@/lib/platform-rbac";
import {
  GOOGLE_OAUTH_STATE_COOKIE,
  GOOGLE_SIGNUP_COOKIE,
  getGoogleRedirectUri,
  getPublicOrigin,
  isGoogleOAuthConfigured,
  signGoogleSignupToken,
  verifyOAuthStateToken,
} from "@/lib/google-oauth";

function clearStateCookie(response: NextResponse) {
  response.cookies.set(GOOGLE_OAUTH_STATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
  return response;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = getPublicOrigin(request);
  const errorParam = url.searchParams.get("error");
  const code = url.searchParams.get("code");
  const returnedState = url.searchParams.get("state");

  if (!isGoogleOAuthConfigured()) {
    return clearStateCookie(
      NextResponse.redirect(`${origin}/login?googleError=not_configured`)
    );
  }

  const cookieStore = await cookies();
  const stateCookie = cookieStore.get(GOOGLE_OAUTH_STATE_COOKIE)?.value;
  const stateData = stateCookie ? await verifyOAuthStateToken(stateCookie) : null;
  const fallbackDest = stateData?.mode === "register" ? "/registro" : "/login";

  if (errorParam) {
    return clearStateCookie(
      NextResponse.redirect(`${origin}${fallbackDest}?googleError=oauth_denied`)
    );
  }

  if (!code || !returnedState || !stateData || stateData.nonce !== returnedState) {
    return clearStateCookie(
      NextResponse.redirect(`${origin}${fallbackDest}?googleError=state_mismatch`)
    );
  }

  try {
    const redirectUri = getGoogleRedirectUri(request);
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
        client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      console.error("[YOB.POS Google OAuth token error]", tokenRes.status);
      return clearStateCookie(
        NextResponse.redirect(`${origin}${fallbackDest}?googleError=oauth_failed`)
      );
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      return clearStateCookie(
        NextResponse.redirect(`${origin}${fallbackDest}?googleError=oauth_failed`)
      );
    }

    const userInfoRes = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      }
    );

    if (!userInfoRes.ok) {
      console.error("[YOB.POS Google OAuth userinfo error]", userInfoRes.status);
      return clearStateCookie(
        NextResponse.redirect(`${origin}${fallbackDest}?googleError=oauth_failed`)
      );
    }

    const profile = (await userInfoRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.sub || !profile.email || profile.email_verified !== true) {
      return clearStateCookie(
        NextResponse.redirect(`${origin}${fallbackDest}?googleError=email_unverified`)
      );
    }

    const email = profile.email.trim().toLowerCase();
    const googleSub = profile.sub;
    const displayName = (profile.name || email.split("@")[0] || "Usuario").trim();
    const picture = typeof profile.picture === "string" ? profile.picture : "";

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ googleSub }, { email }],
      },
      include: { tenant: true },
    });

    if (existingUser) {
      if (!existingUser.isActive) {
        return clearStateCookie(
          NextResponse.redirect(`${origin}/login?googleError=account_disabled`)
        );
      }

      if (
        !isPlatformAdmin(existingUser) &&
        isTenantOperationallyBlocked(existingUser.tenant.operationalStatus)
      ) {
        return clearStateCookie(
          NextResponse.redirect(`${origin}/login?googleError=account_disabled`)
        );
      }

      if (!existingUser.googleSub || (picture && !existingUser.avatarUrl)) {
        await prisma.user.update({
          where: { id: existingUser.id },
          data: {
            ...(!existingUser.googleSub ? { googleSub } : {}),
            ...(picture && !existingUser.avatarUrl ? { avatarUrl: picture } : {}),
          },
        });
      }

      const sessionToken = await createSessionToken({
        userId: existingUser.id,
        tenantId: existingUser.tenantId,
        role: existingUser.role,
        email: existingUser.email || existingUser.username || email,
      });
      await setSessionCookie(sessionToken);

      const response = NextResponse.redirect(
        `${origin}${getDefaultRouteForRole(existingUser.role)}`
      );
      response.cookies.set(GOOGLE_SIGNUP_COOKIE, "", {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
        maxAge: 0,
      });
      return clearStateCookie(response);
    }

    // Usuario nuevo con Gmail verificado -> continuar wizard de creación de negocio
    const signupToken = await signGoogleSignupToken({
      googleSub,
      email,
      name: displayName,
      picture,
    });

    const response = NextResponse.redirect(
      `${origin}/registro?google=1&plan=${encodeURIComponent(stateData.plan)}`
    );
    response.cookies.set(GOOGLE_SIGNUP_COOKIE, signupToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
      maxAge: 900,
    });
    return clearStateCookie(response);
  } catch (err) {
    console.error("[YOB.POS Google OAuth callback error]", err);
    return clearStateCookie(
      NextResponse.redirect(`${origin}${fallbackDest}?googleError=oauth_failed`)
    );
  }
}
