package main

import (
	"context"
	"errors"
)

func mcpPaymentChecks(ctx context.Context, a api, user, other actor) error {
	grant := random()
	registered, err := rpc(ctx, a, user.token, "register_mcp_connection", row{"p_grant_id": grant, "p_client_id": grant, "p_client_name": "MCP payment test", "p_scopes": []string{"payments:create"}})
	if err != nil || allowed(registered) != nil {
		return errors.New("MCP支払いgrantを準備できません")
	}
	const note = "MCP-payment-check"
	args := row{"p_grant_id": grant, "p_book_id": user.book, "p_date": month(), "p_amount": 850, "p_category_id": nil, "p_note": note}
	prepare := func() (string, error) {
		r, err := rpc(ctx, a, user.token, "prepare_mcp_payment", args)
		var p struct {
			OperationID string `json:"operation_id"`
		}
		if err != nil || r.decode(&p) != nil || p.OperationID == "" {
			return "", errors.New("MCP支払いの準備失敗")
		}
		return p.OperationID, nil
	}
	target, err := prepare()
	if err != nil {
		return err
	}
	count := func(want int) error {
		payments, err := rows(ctx, a, user.token, "payments", "&note=eq."+note)
		if err != nil || len(payments) != want {
			return errors.New("MCP支払いの保存件数が不一致")
		}
		return nil
	}
	if err = count(0); err != nil {
		return err
	}
	confirmArgs := row{"p_operation_id": target}
	for k, v := range args {
		confirmArgs[k] = v
	}
	unauthorized, err := rpc(ctx, a, other.token, "confirm_mcp_payment", confirmArgs)
	if err != nil || denied(unauthorized) != nil {
		return errors.New("MCP別利用者の支払い登録が拒否されませんでした")
	}
	// 同一操作の並行再試行が、同じpayment_idに収束することを実APIで確認する。
	type result struct {
		id  float64
		err error
	}
	results := make(chan result, 2)
	for range 2 {
		go func() {
			r, err := rpc(ctx, a, user.token, "confirm_mcp_payment", confirmArgs)
			var saved float64
			if err == nil {
				err = r.decode(&saved)
			}
			results <- result{id: saved, err: err}
		}()
	}
	first, second := <-results, <-results
	if first.err != nil || second.err != nil || first.id == 0 || first.id != second.id {
		return errors.New("MCP同一操作の並行再試行が同じ支払いIDに収束しません")
	}
	if err = count(1); err != nil {
		return err
	}
	separate, err := prepare()
	if err != nil {
		return err
	}
	confirmArgs["p_operation_id"] = separate
	registered, err = rpc(ctx, a, user.token, "confirm_mcp_payment", confirmArgs)
	var saved float64
	if err != nil || registered.decode(&saved) != nil || saved == first.id || saved == 0 {
		return errors.New("MCP同日同額の別操作が別支払いになりません")
	}
	return count(2)
}
