"use client";

import dynamic from "next/dynamic";
import { Outline } from "@/components/ui/outline";

/** Every page reads IndexedDB and the clock of the device, so the server draws only an outline of it. */
export const DashboardLoader = dynamic(() => import("./home/dashboard").then((module) => module.Dashboard), { ssr: false, loading: () => <Outline title="Jatah aman hari ini" /> });
