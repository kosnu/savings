package main

import (
	"context"
	"encoding/json"
	"errors"
)

func mcpPaymentDeletionChecks(ctx context.Context, a api, user, other actor) error {
	grant := random()
	registered, err := rpc(ctx, a, user.token, "register_mcp_connection", row{"p_grant_id": grant, "p_client_id": grant, "p_client_name": "MCP deletion test", "p_scopes": []string{"payments:delete"}})
	if err != nil || allowed(registered) != nil {
		return errors.New("MCP削除grantを準備できません")
	}
	const note = "MCP-payment-deletion-check"
	fixture := row{"book_id": user.book, "date": month(), "amount": 850, "note": note}
	created, err := a.request(ctx, "POST", "/rest/v1/payments", user.token, []row{fixture, fixture})
	var inserted []row
	if err != nil || created.decode(&inserted) != nil || len(inserted) != 2 {
		return errors.New("MCP削除の合成データを準備できません")
	}
	target, sibling := number(inserted[0]["id"]), number(inserted[1]["id"])
	if target <= 0 || sibling <= 0 || target == sibling {
		return errors.New("MCP削除の対象IDが不正です")
	}
	prepare := func(payment float64) (string, error) {
		r, e := rpc(ctx, a, user.token, "prepare_mcp_payment_deletion", row{"p_grant_id": grant, "p_book_id": user.book, "p_payment_id": payment})
		var result struct {
			OperationID string  `json:"operationId"`
			BookID      float64 `json:"bookId"`
			Payment     struct {
				ID float64 `json:"id"`
			} `json:"payment"`
		}
		if e != nil || r.decode(&result) != nil || result.OperationID == "" || result.BookID != user.book || result.Payment.ID != payment {
			return "", errors.New("MCP削除の準備結果に対象IDがありません")
		}
		return result.OperationID, nil
	}
	operation, err := prepare(target)
	if err != nil {
		return err
	}
	confirmArgs := row{"p_grant_id": grant, "p_operation_id": operation, "p_book_id": user.book, "p_payment_id": target}
	unauthorized, err := rpc(ctx, a, other.token, "confirm_mcp_payment_deletion", confirmArgs)
	if err != nil || denied(unauthorized) != nil {
		return errors.New("MCP別利用者の削除が拒否されませんでした")
	}
	// 同一対象の並行再試行で結果を再利用し、同日同額の別支払いは残す。
	type result struct {
		id  float64
		err error
	}
	results := make(chan result, 2)
	for range 2 {
		go func() {
			r, e := rpc(ctx, a, user.token, "confirm_mcp_payment_deletion", confirmArgs)
			var payment float64
			if e == nil {
				e = r.decode(&payment)
			}
			results <- result{payment, e}
		}()
	}
	first, second := <-results, <-results
	if first.err != nil || second.err != nil || first.id != target || second.id != target {
		return errors.New("MCP削除の並行再試行が同じ対象に収束しません")
	}
	remaining, err := rows(ctx, a, user.token, "payments", "&note=eq."+note)
	if err != nil || len(remaining) != 1 || number(remaining[0]["id"]) != sibling {
		return errors.New("MCP削除で別支払いを維持できません")
	}
	operation, err = prepare(sibling)
	if err != nil {
		return err
	}
	// Webと同じREST操作で対象を変更し、古い承認が削除を実行しないことを確認する。
	changed, err := a.request(ctx, "PATCH", "/rest/v1/payments?id=eq."+id(sibling), user.token, row{"amount": 851})
	if err != nil || allowed(changed) != nil {
		return errors.New("MCP削除の競合データを変更できません")
	}
	stale, err := rpc(ctx, a, user.token, "confirm_mcp_payment_deletion", row{"p_grant_id": grant, "p_operation_id": operation, "p_book_id": user.book, "p_payment_id": sibling})
	var staleError struct {
		Code string `json:"code"`
	}
	if err != nil || stale.status != 400 || json.Unmarshal(stale.body, &staleError) != nil || staleError.Code != "22023" {
		return errors.New("MCP削除で変更済み対象が拒否されませんでした")
	}
	remaining, err = rows(ctx, a, user.token, "payments", "&id=eq."+id(sibling))
	if err != nil || len(remaining) != 1 || number(remaining[0]["amount"]) != 851 {
		return errors.New("MCP削除で変更済み対象が維持されませんでした")
	}
	return nil
}
