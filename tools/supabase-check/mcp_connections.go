package main

import (
	"context"
	"fmt"
)

func mcpConnectionChecks(ctx context.Context, a api, user, other actor) error {
	grant := random()
	otherGrant := random()
	permissions := []string{"household:read"}
	for _, id := range []string{grant, otherGrant} {
		r, err := rpc(ctx, a, user.token, "register_mcp_connection", row{"p_grant_id": id, "p_client_id": id, "p_client_name": "MCP test", "p_scopes": permissions})
		if err != nil {
			return err
		}
		if err = allowed(r); err != nil {
			return err
		}
	}
	check := func(token, name string, args row, expected bool) error {
		r, err := rpc(ctx, a, token, name, args)
		if err != nil {
			return err
		}
		var result bool
		if err = r.decode(&result); err != nil {
			return err
		}
		if result != expected {
			return fmt.Errorf("MCP %s expected %v got %v", name, expected, result)
		}
		return nil
	}
	for _, c := range []struct {
		token    string
		name     string
		args     row
		expected bool
	}{
		{user.token, "is_mcp_connection_active", row{"p_grant_id": grant, "p_scopes": permissions}, true},
		{other.token, "revoke_mcp_connection", row{"p_grant_id": grant}, false},
		{user.token, "is_mcp_connection_active", row{"p_grant_id": grant, "p_scopes": []string{"payments:create"}}, false},
		{user.token, "revoke_mcp_connection", row{"p_grant_id": grant}, true},
		{user.token, "is_mcp_connection_active", row{"p_grant_id": grant, "p_scopes": permissions}, false},
		{user.token, "is_mcp_connection_active", row{"p_grant_id": otherGrant, "p_scopes": permissions}, true},
	} {
		if err := check(c.token, c.name, c.args, c.expected); err != nil {
			return err
		}
	}
	for _, c := range []struct {
		token string
		count int
	}{{user.token, 1}, {other.token, 0}} {
		r, err := rpc(ctx, a, c.token, "list_mcp_connections", row{})
		if err != nil {
			return err
		}
		var matches []row
		if err = r.decode(&matches); err != nil {
			return err
		}
		if len(matches) != c.count {
			return fmt.Errorf("MCP connection list expected %d, got %d", c.count, len(matches))
		}
		if c.count == 1 && matches[0]["grant_id"] != otherGrant {
			return fmt.Errorf("MCP wrong active grant")
		}
	}
	return nil
}
