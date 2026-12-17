import type { RouteObject } from "react-router";
import { HomePage } from "@/pages/home-page/home-page";

export const routes: RouteObject[] = [{ path: "/", element: <HomePage /> }];
