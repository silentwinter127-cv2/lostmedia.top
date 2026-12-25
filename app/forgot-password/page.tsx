import type { Metadata } from "next";
import ForgotForm from "@/components/ForgotForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "找回密码" };

export default function ForgotPasswordPage() {
  return (
    <div className="container page-body">
      <div className="page-head">
        <div>
          <h1>找回密码</h1>
          <p>输入注册时填写的邮箱，我们会发送一封重置密码的邮件。</p>
        </div>
      </div>
      <ForgotForm />
    </div>
  );
}
