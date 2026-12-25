import { NextResponse } from "next/server";
import { apiErrorResponse, requireSession } from "@/lib/auth";

export async function GET() {
  try {
    const session = await requireSession();
    return NextResponse.json({
      user: {
        id: session.userId,
        name: session.name,
        email: session.email,
        username: session.username,
        role: session.role,
      },
      tenant: session.tenant,
      subscription: session.subscription,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
