import { createFileRoute } from "@tanstack/react-router";

import { OpsBoardPage } from "../components/board/OpsBoardPage";

export const Route = createFileRoute("/_chat/board")({
  component: OpsBoardPage,
});
