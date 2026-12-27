import { NextResponse } from "next/server";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";
import {
  PLATFORM_ROLE_META,
  PLATFORM_ROLE_PERMISSIONS,
} from "@/lib/platform-rbac";

export async function GET() {
  try {
    const session = await requirePlatformSession();
    return NextResponse.json({
      user: {
        id: session.userId,
        name: session.name,
        email: session.email,
        username: session.username,
        role: session.role,
        platformRole: session.platformRole,
        roleMeta: PLATFORM_ROLE_META[session.platformRole],
        permissions: PLATFORM_ROLE_PERMISSIONS[session.platformRole],
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
