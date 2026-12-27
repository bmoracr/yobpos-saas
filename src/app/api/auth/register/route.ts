import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  apiErrorResponse,
  createSessionToken,
  hashPassword,
  setSessionCookie,
} from "@/lib/auth";
import {
  GOOGLE_OAUTH_ONLY_PASSWORD_SENTINEL,
  GOOGLE_SIGNUP_COOKIE,
  verifyGoogleSignupToken,
} from "@/lib/google-oauth";
import { getSaasPlan } from "@/lib/constants";
import { getStoreInitials } from "@/lib/brand";
import { HEX_COLOR_REGEX, isValidLogoUrl } from "@/lib/validation";
import { getStarterCategories, getStarterProducts } from "@/lib/starter-catalog";
import { trackServerEvent } from "@/lib/telemetry";

const registerSchema = z.object({
  businessName: z.string().trim().min(2, "Ingrese el nombre comercial del negocio."),
  legalName: z.string().trim().optional(),
  businessType: z.enum(["PULPERIA", "ABARROTES", "ROPA", "GENERAL"]).default("PULPERIA"),
  idType: z.enum(["01", "02", "03", "04"]).default("01"),
  taxId: z.string().trim().optional().default(""),
  economicActivity: z.string().trim().optional(),
  sinpePhone: z.string().trim().optional().default(""),
  brandColor: z
    .string()
    .trim()
    .regex(HEX_COLOR_REGEX, "Color de marca inválido.")
    .optional()
    .default("#059669"),
  logoInitials: z.string().trim().max(3, "Máximo 3 iniciales.").optional().default(""),
  logoUrl: z
    .string()
    .trim()
    .refine(isValidLogoUrl, "El logotipo debe ser una imagen PNG, JPG o WebP válida.")
    .optional()
    .default(""),
  ownerName: z.string().trim().min(2, "Ingrese el nombre del propietario."),
  email: z.string().trim().email("Ingrese un correo electrónico válido."),
  password: z.string().optional().default(""),
  useGoogle: z.boolean().optional().default(false),
  planCode: z.enum(["EMPRENDEDOR", "PROFESIONAL", "EMPRESARIAL"]).default("EMPRENDEDOR"),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]).default("MONTHLY"),
  seedStarterCatalog: z.boolean().optional().default(true),
  openInitialRegister: z.boolean().optional().default(true),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    let email = data.email.toLowerCase();
    let googleSub: string | null = null;
    let avatarUrl = "";

    if (data.useGoogle) {
      const cookieStore = await cookies();
      const rawToken = cookieStore.get(GOOGLE_SIGNUP_COOKIE)?.value;
      const verified = rawToken ? await verifyGoogleSignupToken(rawToken) : null;
      if (!verified) {
        return NextResponse.json(
          {
            error:
              "Tu sesión de verificación con Google expiró. Vuelve a hacer clic en 'Continuar con Google'.",
          },
          { status: 400 }
        );
      }
      email = verified.email.toLowerCase();
      googleSub = verified.googleSub;
      avatarUrl = verified.picture || "";
    } else if (data.password.length < 6) {
      return NextResponse.json(
        { error: "La contraseña debe tener al menos 6 caracteres." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findFirst({
      where: googleSub
        ? { OR: [{ email }, { googleSub }] }
        : { email },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Ya existe una cuenta registrada con ese correo electrónico." },
        { status: 409 }
      );
    }

    const plan = getSaasPlan(data.planCode);
    const priceCrc =
      data.billingCycle === "ANNUAL" ? plan.annualPriceCrc : plan.monthlyPriceCrc;
    const passwordHash =
      data.useGoogle && data.password.length < 6
        ? GOOGLE_OAUTH_ONLY_PASSWORD_SENTINEL
        : await hashPassword(data.password);
    const now = new Date();
    const trialEndsAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
    const cleanTaxId = data.taxId ? data.taxId.replace(/\D/g, "") || data.taxId : "";
    const defaultActivity = data.businessType === "ROPA" ? "477101" : "471101";

    const starterCategories = getStarterCategories(data.businessType);
    const starterProducts = data.seedStarterCatalog
      ? getStarterProducts(data.businessType)
      : [];

    const created = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: data.businessName,
          legalName: data.legalName?.trim() || data.businessName,
          businessType: data.businessType,
          idType: data.idType,
          taxId: cleanTaxId,
          economicActivity: data.economicActivity?.trim() || defaultActivity,
          email,
          sinpePhone: data.sinpePhone || "",
          brandColor: data.brandColor,
          logoInitials: getStoreInitials(data.businessName, data.logoInitials),
          logoUrl: data.logoUrl,
          receiptFooter: data.sinpePhone
            ? `¡Gracias por su compra! SINPE Móvil: ${data.sinpePhone}`
            : "¡Gracias por su compra! Pura Vida.",
          onboardingDismissed: false,
        },
      });

      await tx.subscription.create({
        data: {
          tenantId: tenant.id,
          planCode: plan.code,
          status: "TRIAL",
          priceCrc,
          billingCycle: data.billingCycle,
          paymentProvider: "TILOPAY",
          trialEndsAt,
          currentPeriodEnd: trialEndsAt,
          maxUsers: plan.maxUsers,
          maxProducts: plan.maxProducts,
        },
      });

      const user = await tx.user.create({
        data: {
          tenantId: tenant.id,
          name: data.ownerName,
          email,
          googleSub,
          avatarUrl,
          passwordHash,
          role: "OWNER",
        },
      });

      const categoryMap = new Map<string, string>();
      for (const cat of starterCategories) {
        const createdCat = await tx.category.create({
          data: {
            tenantId: tenant.id,
            name: cat.name,
            color: cat.color,
          },
        });
        categoryMap.set(cat.name, createdCat.id);
      }

      for (const prod of starterProducts) {
        await tx.product.create({
          data: {
            tenantId: tenant.id,
            categoryId: categoryMap.get(prod.categoryName) ?? null,
            name: prod.name,
            description: prod.description,
            sku: prod.sku,
            barcode: prod.barcode,
            cabysCode: prod.cabysCode,
            ivaRate: prod.ivaRate,
            ivaTariffCode: prod.ivaTariffCode,
            unitOfMeasure: prod.unitOfMeasure,
            allowDecimalQty: prod.allowDecimalQty,
            hasVariants: prod.hasVariants,
            price: prod.price,
            cost: prod.cost,
            stock: prod.stock,
            minStock: prod.minStock,
            variants: prod.variants
              ? {
                  create: prod.variants.map((v) => ({
                    tenantId: tenant.id,
                    size: v.size,
                    color: v.color,
                    sku: v.sku,
                    barcode: v.barcode,
                    stock: v.stock,
                    minStock: v.minStock,
                  })),
                }
              : undefined,
          },
        });
      }

      if (data.openInitialRegister) {
        await tx.cashRegisterSession.create({
          data: {
            tenantId: tenant.id,
            userId: user.id,
            openedByUserId: user.id,
            registerLabel: "Caja Principal",
            branchCode: tenant.branchCode || "001",
            status: "OPEN",
            openingAmount: 0,
            notes: "Apertura automática inicial",
          },
        });
      }

      return { tenant, user };
    });

    const token = await createSessionToken({
      userId: created.user.id,
      tenantId: created.tenant.id,
      role: created.user.role,
      email: created.user.email || "",
    });
    await setSessionCookie(token);

    await trackServerEvent({
      tenantId: created.tenant.id,
      userId: created.user.id,
      eventType: "FEATURE_USED",
      module: "registro",
      elementId: "tenant_registered",
      path: "/api/auth/register",
      metadata: {
        businessType: data.businessType,
        planCode: data.planCode,
        authProvider: data.useGoogle ? "google" : "password",
      },
    });

    const response = NextResponse.json(
      {
        user: {
          id: created.user.id,
          name: created.user.name,
          email: created.user.email,
          role: created.user.role,
        },
        tenant: {
          id: created.tenant.id,
          name: created.tenant.name,
          businessType: created.tenant.businessType,
        },
        redirectTo: "/app/dashboard?bienvenida=1",
      },
      { status: 201 }
    );
    if (data.useGoogle) {
      response.cookies.set(GOOGLE_SIGNUP_COOKIE, "", {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
        maxAge: 0,
      });
    }
    return response;
  } catch (error) {
    return apiErrorResponse(error);
  }
}
