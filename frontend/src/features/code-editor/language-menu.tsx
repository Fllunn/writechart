import { Check } from "lucide-react";
import { AppMenu, Caret, menuItemClass } from "@/components/app-menu";
import { Button } from "@/components/ui/button";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import type { EditorLanguage } from "./editor-extensions";
import { LanguageBadge } from "./language-badge";
import { languageNames } from "./language-names";

const languages = Object.keys(languageNames) as EditorLanguage[];

interface LanguageMenuProps {
  readonly guided?: boolean | undefined;
  readonly language: EditorLanguage;
  readonly onChange: (language: EditorLanguage) => void;
}

export function LanguageMenu({ language, onChange, guided }: LanguageMenuProps) {
  return (
    <AppMenu
      name="Выбор языка"
      guided={guided}
      trigger={
        <Button
          variant="ghost"
          aria-label={`Язык: ${languageNames[language]}`}
          title="Язык программы"
          data-tour-target="language"
          className="h-8.5 gap-2 px-2.25 text-sm text-[#e3e8f4] hover:bg-white/10 hover:text-white aria-expanded:bg-white/10 aria-expanded:text-white"
        >
          <LanguageBadge language={language} />
          {languageNames[language]}
          <Caret />
        </Button>
      }
    >
      <DropdownMenuGroup>
        <DropdownMenuLabel className="px-2.5 py-1.75 text-xs font-normal">
          Язык программы
        </DropdownMenuLabel>
        {languages.map((id) => (
          <DropdownMenuItem key={id} className={menuItemClass} onClick={() => onChange(id)}>
            <LanguageBadge language={id} />
            {languageNames[id]}
            {id === language && <Check className="ml-auto" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuGroup>
    </AppMenu>
  );
}
