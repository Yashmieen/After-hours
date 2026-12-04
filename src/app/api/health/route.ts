import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb/connect";

export async function GET() {
  try {
    await connectDB();
    const state = mongoose.connection.readyState;
    return NextResponse.json(
      {
        ok: state === 1,
        status: state === 1 ? "healthy" : "degraded",
        database: state === 1 ? "connected" : "disconnected",
        timestamp: new Date().toISOString(),
      },
      { status: state === 1 ? 200 : 503 }
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        status: "unhealthy",
        database: "error",
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
