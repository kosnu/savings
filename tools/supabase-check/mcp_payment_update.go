package main

import (
	"context"
	"errors"
)

func mcpPaymentUpdateChecks(ctx context.Context, a api, user, other actor) error {
	grant := random()
	r, err := rpc(ctx, a, user.token, "register_mcp_connection", row{"p_grant_id": grant, "p_client_id": grant, "p_client_name": "MCP update test", "p_scopes": []string{"payments:update"}})
	if err != nil || allowed(r) != nil {
		return errors.New("MCP変更grantを準備できません")
	}
	r, err = a.request(ctx, "POST", "/rest/v1/payments", user.token, row{"book_id": user.book, "date": "2027-01-01", "amount": 850, "note": "MCP update"})
	var created []row
	if err != nil || r.decode(&created) != nil || len(created) != 1 {
		return errors.New("MCP変更対象を準備できません")
	}
	paymentID := number(created[0]["id"])
	path := "&id=eq." + id(paymentID)
	for _, malformed := range []row{
		{"date": "today"},
		{"amount": 850.001},
		{"categoryId": 1.5},
	} {
		response, e := rpc(ctx, a, user.token, "prepare_mcp_payment_update", row{"p_grant_id": grant, "p_book_id": user.book, "p_payment_id": paymentID, "p_changes": malformed})
		if e != nil || response.status != 400 {
			return errors.New("DB変換で承認内容が変わる入力を拒否できませんでした")
		}
	}

	prepare := func(changes row) (row, error) {
		args := row{"p_grant_id": grant, "p_book_id": user.book, "p_payment_id": paymentID, "p_changes": changes}
		response, e := rpc(ctx, a, user.token, "prepare_mcp_payment_update", args)
		var prepared struct {
			OperationID string `json:"operation_id"`
		}
		if e != nil || response.decode(&prepared) != nil || prepared.OperationID == "" {
			return nil, errors.New("MCP変更の準備に失敗しました")
		}
		args["p_operation_id"] = prepared.OperationID
		return args, nil
	}
	confirmArgs, err := prepare(row{"date": "2026-12-31"})
	if err != nil {
		return err
	}
	payments, err := rows(ctx, a, user.token, "payments", path)
	if err != nil || len(payments) != 1 || payments[0]["date"] != "2027-01-01" {
		return errors.New("準備だけで支払いが変更されました")
	}
	unauthorized, err := rpc(ctx, a, other.token, "confirm_mcp_payment_update", confirmArgs)
	if err != nil || denied(unauthorized) != nil {
		return errors.New("別利用者の支払い変更が拒否されませんでした")
	}
	// 並行した再試行は同じ支払いの確定結果を取得する。
	results := make(chan bool, 2)
	for range 2 {
		go func() {
			response, e := rpc(ctx, a, user.token, "confirm_mcp_payment_update", confirmArgs)
			var saved float64
			results <- e == nil && response.decode(&saved) == nil && saved == paymentID
		}()
	}
	first, second := <-results, <-results
	if !first || !second {
		return errors.New("MCP変更の並行再試行が同一結果になりません")
	}
	payments, err = rows(ctx, a, user.token, "payments", path)
	if err != nil || len(payments) != 1 || payments[0]["date"] != "2026-12-31" || number(payments[0]["amount"]) != 850 || payments[0]["note"] != "MCP update" {
		return errors.New("MCP変更後の支払いが一致しません")
	}
	staleArgs, err := prepare(row{"amount": 900})
	if err != nil {
		return err
	}
	r, err = a.request(ctx, "PATCH", "/rest/v1/payments?id=eq."+id(paymentID), user.token, row{"note": "Web update"})
	if err != nil || allowed(r) != nil {
		return errors.New("Web変更に失敗しました")
	}
	r, err = rpc(ctx, a, user.token, "confirm_mcp_payment_update", staleArgs)
	if err != nil || r.status != 400 {
		return errors.New("承認後の別変更を検出できませんでした")
	}
	r, err = rpc(ctx, a, user.token, "confirm_mcp_payment_update", confirmArgs)
	if err != nil || allowed(r) != nil {
		return errors.New("完了済み変更の再試行に失敗しました")
	}
	payments, err = rows(ctx, a, user.token, "payments", path)
	if err != nil || len(payments) != 1 || number(payments[0]["amount"]) != 850 || payments[0]["note"] != "Web update" {
		return errors.New("古い操作で変更が上書きされました")
	}
	return nil
}
