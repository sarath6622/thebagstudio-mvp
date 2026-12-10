import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { DummyGateway } from "@/components/DummyGateway";
import { RazorpayCheckout } from "@/components/RazorpayCheckout";
import { gateway } from "@/lib/payments";
import { ensureGatewayOrder } from "@/lib/gateway-order";

export const metadata = { title: "Payment" };

export default async function PayPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const user = await requireUser(`/pay/${orderId}`);
  const order = await db.order.findFirst({ where: { id: orderId, userId: user.id } });
  if (!order) notFound();
  if (!["PENDING_PAYMENT", "PAYMENT_FAILED"].includes(order.status)) redirect(`/orders/${order.id}`);
  // Every payment attempt for this order is made against one gateway order (D-053).
  const providerOrderId = await ensureGatewayOrder(order);
  const checkout = gateway.checkout({ providerOrderId, amount: order.total });
  const common = { orderId: order.id, orderNumber: order.number, amount: formatINR(order.total), failed: order.status === "PAYMENT_FAILED" };
  if (checkout.provider === "dummy") return <DummyGateway {...common} />;
  return (
    <RazorpayCheckout
      {...common}
      keyId={checkout.keyId}
      providerOrderId={checkout.providerOrderId}
      amountPaise={checkout.amount}
      testMode={checkout.testMode}
      site={checkout.site}
      prefill={{ name: order.shipName, contact: user.phone }}
    />
  );
}
