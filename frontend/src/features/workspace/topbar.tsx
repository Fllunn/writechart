import type { ReactNode } from "react";

import logo from "@/assets/logo.svg?no-inline";

/** Шапка: название слева, кнопки страницы справа (слот). */
export function Topbar({ actions }: { readonly actions: ReactNode }) {
  return (
    <header className="flex h-17 flex-none items-center justify-between gap-3 border-b bg-white px-6 max-[1000px]:px-4 max-[760px]:h-14.5 max-[760px]:gap-1.5 max-[760px]:px-3.5">
      <h1 className="flex items-center gap-[9px] text-[23px] leading-none font-[735] tracking-[-0.04em] text-[#171c2a] max-[1000px]:gap-[7px] max-[1000px]:text-[21px] max-[760px]:gap-1.5 max-[760px]:text-xl max-[355px]:text-lg">
        <img
          src={logo}
          alt=""
          draggable={false}
          width="35"
          height="34"
          className="shrink-0 max-[760px]:size-[29px]"
        />
        Writechart
      </h1>
      <div className="flex items-center gap-1 text-[#394255]">{actions}</div>
    </header>
  );
}
