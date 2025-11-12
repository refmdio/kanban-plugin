use extism_pdk::*;
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
struct ExecInput {
    action: String,
    payload: serde_json::Value,
    ctx: serde_json::Value,
}

#[derive(Serialize, Default)]
struct ExecOutput {
    ok: bool,
    data: Option<serde_json::Value>,
    effects: Vec<serde_json::Value>,
    error: Option<serde_json::Value>,
}

#[plugin_fn]
pub fn exec(input: Json<ExecInput>) -> FnResult<Json<ExecOutput>> {
    let inx = input.0;
    let mut out = ExecOutput { ok: false, ..Default::default() };

    match inx.action.as_str() {
        // Create a new Kanban document with default columns
        "kanban.create" => {
            let title = inx
                .payload
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or("Kanban");

            // Default columns
            let columns = serde_json::json!({
                "columns": [
                    {"id":"todo","name":"Todo","color":"#94a3b8"},
                    {"id":"inprogress","name":"In Progress","color":"#f59e0b"},
                    {"id":"done","name":"Done","color":"#10b981"}
                ]
            });

            out.ok = true;
            out.effects.push(serde_json::json!({
                "type":"createDocument",
                "title":title,
                "docType":"document"
            }));
            // Identify as Kanban for file tree
            out.effects.push(serde_json::json!({
                "type":"putKv",
                "scope":"doc",
                "key":"meta",
                "value": {"isKanban": true}
            }));
            // Persist columns config
            out.effects.push(serde_json::json!({
                "type":"putKv",
                "scope":"doc",
                "key":"kanban",
                "value": columns
            }));
            // Navigate to mounted route
            out.effects.push(serde_json::json!({
                "type":"navigate",
                "to":"/kanban/:createdDocId"
            }));
        }

        // Create a card (record) within a doc
        "kanban.create_card" => {
            let doc_id = inx.payload.get("docId").and_then(|v| v.as_str()).unwrap_or("");
            let data = inx.payload.get("data").cloned().unwrap_or(serde_json::json!({}));
            if doc_id.is_empty() {
                out.ok = false;
                out.error = Some(serde_json::json!({"code":"BAD_REQUEST"}));
            } else {
                out.ok = true;
                out.effects.push(serde_json::json!({
                    "type":"createRecord",
                    "scope":"doc",
                    "docId": doc_id,
                    "kind":"card",
                    "data": data
                }));
            }
        }

        // Update a card by record id
        "kanban.update_card" => {
            let id = inx.payload.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let patch = inx.payload.get("patch").cloned().unwrap_or(serde_json::json!({}));
            if id.is_empty() {
                out.ok = false;
                out.error = Some(serde_json::json!({"code":"BAD_REQUEST"}));
            } else {
                out.ok = true;
                out.effects.push(serde_json::json!({
                    "type":"updateRecord",
                    "recordId": id,
                    "patch": patch
                }));
            }
        }

        // Move a card across columns and/or order
        "kanban.move_card" => {
            let id = inx.payload.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let column_id = inx.payload.get("columnId").cloned();
            let order = inx.payload.get("order").cloned();
            if id.is_empty() {
                out.ok = false;
                out.error = Some(serde_json::json!({"code":"BAD_REQUEST"}));
            } else {
                let mut patch = serde_json::Map::new();
                if let Some(c) = column_id { patch.insert("columnId".to_string(), c); }
                if let Some(o) = order { patch.insert("order".to_string(), o); }
                out.ok = true;
                out.effects.push(serde_json::json!({
                    "type":"updateRecord",
                    "recordId": id,
                    "patch": serde_json::Value::Object(patch)
                }));
            }
        }

        // Delete a card by record id
        "kanban.delete_card" => {
            let id = inx.payload.get("id").and_then(|v| v.as_str()).unwrap_or("");
            if id.is_empty() {
                out.ok = false;
                out.error = Some(serde_json::json!({"code":"BAD_REQUEST"}));
            } else {
                out.ok = true;
                out.effects.push(serde_json::json!({"type":"deleteRecord","recordId":id}));
            }
        }

        // Comments
        "kanban.create_comment" => {
            let doc_id = inx.payload.get("docId").and_then(|v| v.as_str()).unwrap_or("");
            let data = inx.payload.get("data").cloned().unwrap_or(serde_json::json!({}));
            if doc_id.is_empty() {
                out.ok = false;
                out.error = Some(serde_json::json!({"code":"BAD_REQUEST"}));
            } else {
                out.ok = true;
                out.effects.push(serde_json::json!({
                    "type":"createRecord","scope":"doc","docId": doc_id,"kind":"comment","data": data
                }));
            }
        }
        "kanban.update_comment" => {
            let id = inx.payload.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let patch = inx.payload.get("patch").cloned().unwrap_or(serde_json::json!({}));
            if id.is_empty() {
                out.ok = false;
                out.error = Some(serde_json::json!({"code":"BAD_REQUEST"}));
            } else {
                out.ok = true;
                out.effects.push(serde_json::json!({"type":"updateRecord","recordId":id,"patch":patch}));
            }
        }
        "kanban.delete_comment" => {
            let id = inx.payload.get("id").and_then(|v| v.as_str()).unwrap_or("");
            if id.is_empty() {
                out.ok = false;
                out.error = Some(serde_json::json!({"code":"BAD_REQUEST"}));
            } else {
                out.ok = true;
                out.effects.push(serde_json::json!({"type":"deleteRecord","recordId":id}));
            }
        }

        // Replace columns
        "kanban.update_columns" => {
            let value = inx.payload.get("columns").cloned().unwrap_or(serde_json::json!({"columns":[]}));
            out.ok = true;
            out.effects.push(serde_json::json!({
                "type":"putKv",
                "scope":"doc",
                "key":"kanban",
                "value": serde_json::json!({"columns": value})
            }));
        }

        // Activity (timeline)
        "kanban.create_activity" => {
            let doc_id = inx.payload.get("docId").and_then(|v| v.as_str()).unwrap_or("");
            let data = inx.payload.get("data").cloned().unwrap_or(serde_json::json!({}));
            if doc_id.is_empty() {
                out.ok = false;
                out.error = Some(serde_json::json!({"code":"BAD_REQUEST"}));
            } else {
                out.ok = true;
                out.effects.push(serde_json::json!({
                    "type":"createRecord","scope":"doc","docId": doc_id,"kind":"activity","data": data
                }));
            }
        }
        "kanban.update_activity" => {
            let id = inx.payload.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let patch = inx.payload.get("patch").cloned().unwrap_or(serde_json::json!({}));
            if id.is_empty() {
                out.ok = false;
                out.error = Some(serde_json::json!({"code":"BAD_REQUEST"}));
            } else {
                out.ok = true;
                out.effects.push(serde_json::json!({"type":"updateRecord","recordId":id,"patch":patch}));
            }
        }
        "kanban.delete_activity" => {
            let id = inx.payload.get("id").and_then(|v| v.as_str()).unwrap_or("");
            if id.is_empty() {
                out.ok = false;
                out.error = Some(serde_json::json!({"code":"BAD_REQUEST"}));
            } else {
                out.ok = true;
                out.effects.push(serde_json::json!({"type":"deleteRecord","recordId":id}));
            }
        }

        _ => {
            out.ok = false;
            out.error = Some(serde_json::json!({"code":"UNKNOWN_ACTION"}));
        }
    }

    Ok(Json(out))
}
