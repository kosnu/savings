package main

import (
	"context"
	"fmt"
)

// MCPの埋め込み取得経路でも、本人JWTの帳簿権限が適用されることを確認する。
func mcpHouseholdReadChecks(ctx context.Context, a api, owner, other actor) error {
	const query = "/rest/v1/books?select=id,name,categories(id,name,emoji)&categories.order=id.asc&id=eq."
	response, err := a.request(ctx, "GET", query+id(owner.book), owner.token, nil)
	if err != nil {
		return err
	}
	var books []struct {
		ID         float64 `json:"id"`
		Categories []struct {
			ID float64 `json:"id"`
		} `json:"categories"`
	}
	if err := response.decode(&books); err != nil || len(books) != 1 || books[0].ID != owner.book || len(books[0].Categories) != 1 || books[0].Categories[0].ID != owner.category {
		return fmt.Errorf("MCP本人帳簿・カテゴリの埋め込み取得に失敗 (HTTP %d, books=%d)", response.status, len(books))
	}
	response, err = a.request(ctx, "GET", query+id(other.book), owner.token, nil)
	if err != nil {
		return err
	}
	books = nil
	if err := response.decode(&books); err != nil || len(books) != 0 {
		return fmt.Errorf("MCP権限外帳簿の埋め込み取得が拒否されませんでした")
	}
	return nil
}

// 実Data APIで本人JWTと対象帳簿を使い、Webの集計と同じ値を取得する。
func mcpMonthlySummaryChecks(ctx context.Context, a api, owner, other actor) error {
	args := row{"p_book_id": owner.book, "p_month": month()}
	response, err := rpc(ctx, a, owner.token, "get_mcp_monthly_summary", args)
	var summary struct {
		Book struct {
			ID float64 `json:"id"`
		} `json:"book"`
		BudgetStatus string  `json:"budgetStatus"`
		BudgetAmount float64 `json:"budgetAmount"`
		Total        float64 `json:"totalExpenditures"`
		Remaining    float64 `json:"remainingAmount"`
	}
	if err != nil || response.decode(&summary) != nil || summary.Book.ID != owner.book ||
		summary.BudgetStatus != "amount" || summary.BudgetAmount != 2000 || summary.Total != 10 || summary.Remaining != 1990 {
		return fmt.Errorf("MCP月次集計が本人データと一致しません (HTTP %d)", response.status)
	}
	args["p_book_id"] = other.book
	response, err = rpc(ctx, a, owner.token, "get_mcp_monthly_summary", args)
	if err != nil || denied(response) != nil {
		return fmt.Errorf("MCP権限外帳簿の月次集計が拒否されませんでした")
	}
	return nil
}
