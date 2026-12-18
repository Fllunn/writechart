export interface ManualStep {
  readonly service: string;
  readonly text: string;
}

/** Шаги для человека, который добавляет MCP-сервер сам: там, где агент не подключится по промпту. */
export function manualSteps(url: string): readonly ManualStep[] {
  return [
    {
      service: "claude.ai и Claude Desktop",
      text: `Откройте «Настройки», затем «Коннекторы», нажмите «Добавить свой коннектор» и вставьте адрес ${url}.`,
    },
    {
      service: "ChatGPT",
      text: `Откройте «Настройки», затем «Приложения», включите режим разработчика, нажмите «Создать приложение», вставьте адрес ${url} и выберите вход без авторизации.`,
    },
    {
      service: "Claude Code",
      text: `Выполните в терминале: claude mcp add --transport http writechart ${url}`,
    },
    {
      service: "Cursor",
      text: `Откройте «Settings», затем «MCP», нажмите «Add new MCP server» и вставьте адрес ${url}.`,
    },
  ];
}
