import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { DummyGateway } from "@/components/DummyGateway";

export const metadata = { title: "Payment" };

export default async function PayPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const user = await requireUser(`/pay/${orderId}`);
  const order = await db.order.findFirst({ where: { id: orderId, userId: user.id } });
  if (!order) notFound();
  if (!["PENDING_PAYMENT", "PAYMENT_FAILED"].includes(order.status)) redirect(`/orders/${order.id}`);
  return <DummyGateway orderId={order.id} orderNumber={order.number} amount={formatINR(order.total)} failed={order.status === "PAYMENT_FAILED"} />;
}
