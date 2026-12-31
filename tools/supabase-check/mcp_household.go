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

// 本人JWTでカテゴリ予算・支出と未分類の実RPC応答を確認する。
func mcpCategorySummaryChecks(ctx context.Context, a api, owner, other actor) error {
	args := row{"p_book_id": owner.book, "p_month": month()}
	response, err := rpc(ctx, a, owner.token, "get_mcp_category_summary", args)
	var summary struct {
		Book struct {
			ID float64 `json:"id"`
		} `json:"book"`
		Categories []struct {
			ID         *float64 `json:"categoryId"`
			Kind       string   `json:"kind"`
			Status     string   `json:"budgetStatus"`
			Budget     *float64 `json:"budgetAmount"`
			Total      float64  `json:"totalAmount"`
			Difference *float64 `json:"budgetDifference"`
		} `json:"categories"`
	}
	if err != nil || response.decode(&summary) != nil || summary.Book.ID != owner.book || len(summary.Categories) != 2 {
		return fmt.Errorf("MCPカテゴリ集計取得失敗 (HTTP %d)", response.status)
	}
	c, uncategorized := summary.Categories[0], summary.Categories[1]
	if c.ID == nil || *c.ID != owner.category || c.Status != "amount" || c.Budget == nil || *c.Budget != 1000 ||
		c.Total != 10 || c.Difference == nil || *c.Difference != 990 || uncategorized.ID != nil ||
		uncategorized.Kind != "uncategorized" || uncategorized.Status != "unset" || uncategorized.Total != 0 || uncategorized.Budget != nil || uncategorized.Difference != nil {
		return fmt.Errorf("MCPカテゴリ別予算・支出が本人データと一致しません")
	}
	args["p_book_id"] = other.book
	response, err = rpc(ctx, a, owner.token, "get_mcp_category_summary", args)
	if err != nil || denied(response) != nil {
		return fmt.Errorf("MCP権限外帳簿のカテゴリ集計が拒否されませんでした")
	}
	return nil
}

// 支払い検索は期間の両端を含み、本人JWTで実Data APIを呼び出す。
func paymentSearchArgs(book float64) row {
	return row{"p_book_id": book, "p_start_date": month(), "p_end_date": month(),
		"p_category_id": nil, "p_uncategorized": false, "p_note_query": nil,
		"p_before_date": nil, "p_before_id": nil}
}

type paymentSearchCursor struct {
	Date string  `json:"date"`
	ID   float64 `json:"id"`
}
type paymentSearchPage struct {
	Book struct {
		ID float64 `json:"id"`
	} `json:"book"`
	Payments []struct {
		ID         float64  `json:"id"`
		Date       string   `json:"date"`
		Amount     float64  `json:"amount"`
		CategoryID *float64 `json:"categoryId"`
	} `json:"payments"`
	NextCursor *paymentSearchCursor `json:"nextCursor"`
}

func mcpPaymentSearchChecks(ctx context.Context, a api, owner, other actor) error {
	args := paymentSearchArgs(owner.book)
	args["p_category_id"] = owner.category
	response, err := rpc(ctx, a, owner.token, "search_mcp_payments", args)
	var page paymentSearchPage
	if err != nil || response.decode(&page) != nil || page.Book.ID != owner.book || len(page.Payments) != 1 ||
		page.Payments[0].Amount != 10 || page.Payments[0].CategoryID == nil || *page.Payments[0].CategoryID != owner.category || page.NextCursor != nil {
		return fmt.Errorf("MCP支払い検索の本人明細が不一致 (HTTP %d)", response.status)
	}
	args = paymentSearchArgs(other.book)
	response, err = rpc(ctx, a, owner.token, "search_mcp_payments", args)
	if err != nil || denied(response) != nil {
		return fmt.Errorf("MCP権限外帳簿の支払い検索が拒否されませんでした")
	}
	return nil
}

// 同日1001件を実RPC経由で最後まで取得し、ID順と重複・欠落を検証する。
func mcpPaymentSearchPagination(ctx context.Context, a api, owner actor, expected int) error {
	args := paymentSearchArgs(owner.book)
	count := 0
	var previousID float64
	for {
		response, err := rpc(ctx, a, owner.token, "search_mcp_payments", args)
		var page paymentSearchPage
		if err != nil || response.decode(&page) != nil || page.Book.ID != owner.book || len(page.Payments) > 30 {
			return fmt.Errorf("MCP支払い検索ページ取得失敗 (HTTP %d)", response.status)
		}
		for _, p := range page.Payments {
			if p.Date != month() || p.Amount != 1 || p.CategoryID != nil || (count > 0 && p.ID >= previousID) {
				return fmt.Errorf("MCP支払い検索の明細または順序が不一致")
			}
			count++
			previousID = p.ID
		}
		if count > expected {
			return fmt.Errorf("MCP支払い検索件数超過")
		}
		if page.NextCursor == nil {
			break
		}
		if len(page.Payments) != 30 || page.NextCursor.ID != previousID || page.NextCursor.Date != month() {
			return fmt.Errorf("MCP支払い検索カーソルが不一致")
		}
		args["p_before_date"] = page.NextCursor.Date
		args["p_before_id"] = page.NextCursor.ID
	}
	if count != expected {
		return fmt.Errorf("MCP支払い検索の欠落: %d/%d", count, expected)
	}
	return nil
}
