/*
# Open access mode: auto-approve members in ensure_membership

1. Plain-English explanation
- The "Открытый доступ" (open access) community setting previously had no effect on
  membership: every new non-admin user was still created as "pending" and had to be
  approved manually by an administrator.
- This migration updates the `ensure_membership` function so the community's
  `access_mode` is respected:
  - In OPEN mode ("open"): any new user who is not a group admin joins directly as
    an approved participant ("approved"). Users who were previously waiting in
    "pending" are automatically approved the next time they open the app.
    Users who were explicitly "rejected" or "blocked" are NOT re-approved.
  - In CLOSED mode ("closed"): behaviour is unchanged — new users are created as
    "pending" and wait for administrator approval.

2. Modified functions
- `public.ensure_membership(p_vk_id text, p_vk_group_id bigint, p_is_group_admin boolean)`
  - Now reads the community's `access_mode` after upserting the community row.
  - New memberships: status = 'approved' when access mode is 'open' (and the user
    is not a group admin); otherwise 'pending' as before. Group admins always get
    role 'admin' and status 'approved'.
  - Existing pending memberships: upgraded to 'approved' in open mode; role is
    left unchanged.
  - Rejected/blocked memberships are never changed by this logic.

3. Security
- No changes to RLS, grants, or table structures. The function remains
  SECURITY DEFINER with a fixed search_path.
- The access-mode check uses an explicit row lookup inside the function, so it
  cannot be bypassed by caller-supplied arguments.
*/

CREATE OR REPLACE FUNCTION public.ensure_membership(p_vk_id text, p_vk_group_id bigint, p_is_group_admin boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
v_role text;
v_status text;
v_access_mode text;
BEGIN
IF p_vk_group_id IS NULL OR p_vk_group_id < 0 THEN
RAISE EXCEPTION 'Некорректный ID сообщества';
END IF;
INSERT INTO communities (vk_group_id) VALUES (p_vk_group_id)
ON CONFLICT (vk_group_id) DO NOTHING;

SELECT access_mode INTO v_access_mode
FROM communities
WHERE vk_group_id = p_vk_group_id;

SELECT role, status INTO v_role, v_status FROM memberships
WHERE vk_id = p_vk_id AND vk_group_id = p_vk_group_id;

IF NOT FOUND THEN
IF p_is_group_admin THEN
v_role := 'admin';
v_status := 'approved';
ELSIF v_access_mode = 'open' THEN
v_role := 'user';
v_status := 'approved';
ELSE
v_role := 'user';
v_status := 'pending';
END IF;
INSERT INTO memberships (vk_id, vk_group_id, role, status)
VALUES (p_vk_id, p_vk_group_id, v_role, v_status);
ELSIF p_is_group_admin AND v_role <> 'admin' THEN
UPDATE memberships SET role = 'admin', status = 'approved'
WHERE vk_id = p_vk_id AND vk_group_id = p_vk_group_id;
v_role := 'admin';
v_status := 'approved';
ELSIF NOT p_is_group_admin AND v_access_mode = 'open' AND v_status = 'pending' THEN
UPDATE memberships SET status = 'approved'
WHERE vk_id = p_vk_id AND vk_group_id = p_vk_group_id;
v_status := 'approved';
END IF;
RETURN jsonb_build_object('role', v_role, 'status', v_status);
END;
$function$;
