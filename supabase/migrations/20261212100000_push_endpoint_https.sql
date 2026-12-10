-- A push endpoint is a URL the scheduler sends to with a signed token, so only https is stored.
-- Not validated against rows already there: the scheduler refuses and drops any other host itself.
alter table public.push_subscription
  add constraint push_subscription_endpoint_https check (endpoint ~ '^https://') not valid;
