import { join } from "node:path";
import { createServer } from "node:http";

// The actual CLI posts its conversation here. Only a resumed conversation
// contains the previous answer, so a lost session breaks the follow-up.
export const model = createServer(async (req, res) => {
  if (!req.url.startsWith("/v1/messages")) return res.writeHead(404).end();
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw);
  const conversation = JSON.stringify(body.messages);
  const read = conversation.includes("inspect the fixture");
  const write = conversation.includes("create the fixture");
  const result = body.messages.flatMap(message => message.content)
    .find(block => block.type === "tool_result" && block.tool_use_id === "toolu_fixture");
  const text = write && result
    ? result.is_error ? "Write failed" : "Write succeeded"
    : read && result
    ? JSON.stringify(result.content).includes("export const sample = 1;") ? "Read succeeded" : "Read failed"
    : conversation.includes("First Claude reply")
    ? "Resumed Claude reply" : "First Claude reply";
  const message = {
    id: "msg_" + crypto.randomUUID(), type: "message", role: "assistant",
    model: body.model, content: [], stop_reason: null, stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 1 },
  };
  if (!body.stream) {
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ ...message, content: [{ type: "text", text }], stop_reason: "end_turn" }));
  }
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  function emit(type, data = {}) {
    res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  }
  emit("message_start", { message });
  if ((read || write) && !result) {
    const file_path = join(process.cwd(), "SampleProject", write ? "created.txt" : "sample.ts");
    const input = write ? { file_path, content: "Written by Claude" } : { file_path };
    emit("content_block_start", { index: 0, content_block: {
      type: "tool_use", id: "toolu_fixture", name: write ? "Write" : "Read", input: {},
    } });
    emit("content_block_delta", { index: 0, delta: {
      type: "input_json_delta", partial_json: JSON.stringify(input),
    } });
    emit("content_block_stop", { index: 0 });
    emit("message_delta", { delta: { stop_reason: "tool_use", stop_sequence: null }, usage: { output_tokens: 10 } });
    emit("message_stop");
    return res.end();
  }
  emit("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
  function delta(text) {
    emit("content_block_delta", { index: 0, delta: { type: "text_delta", text } });
  }
  if (conversation.includes("pause this response")) {
    delta("Waiting for cancellation");
    return;
  }
  delta(text.slice(0, 5));
  delta(text.slice(5));
  emit("content_block_stop", { index: 0 });
  emit("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } });
  emit("message_stop");
  res.end();
});
