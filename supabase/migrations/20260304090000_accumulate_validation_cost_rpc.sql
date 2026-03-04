-- Atomic validation cost accumulation to prevent concurrent update races
-- Fixes Logic-5: saveValidationCost() fallback read-modify-write race condition
CREATE OR REPLACE FUNCTION accumulate_validation_cost(
  p_solution_id UUID,
  p_input_tokens BIGINT,
  p_output_tokens BIGINT,
  p_total_cost DOUBLE PRECISION,
  p_validated_at TEXT
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  existing_cost JSONB;
BEGIN
  -- Read current cost with row-level lock to prevent concurrent reads
  SELECT validation_cost INTO existing_cost
  FROM intent_solutions
  WHERE id = p_solution_id
  FOR UPDATE;

  -- Accumulate or initialize
  IF existing_cost IS NOT NULL AND existing_cost != 'null'::jsonb THEN
    UPDATE intent_solutions
    SET validation_cost = jsonb_build_object(
      'inputTokens', (existing_cost->>'inputTokens')::bigint + p_input_tokens,
      'outputTokens', (existing_cost->>'outputTokens')::bigint + p_output_tokens,
      'totalCost', (existing_cost->>'totalCost')::double precision + p_total_cost,
      'validatedAt', p_validated_at
    )
    WHERE id = p_solution_id;
  ELSE
    UPDATE intent_solutions
    SET validation_cost = jsonb_build_object(
      'inputTokens', p_input_tokens,
      'outputTokens', p_output_tokens,
      'totalCost', p_total_cost,
      'validatedAt', p_validated_at
    )
    WHERE id = p_solution_id;
  END IF;
END;
$$;

-- Grant execute to service_role only
REVOKE ALL ON FUNCTION accumulate_validation_cost(UUID, BIGINT, BIGINT, DOUBLE PRECISION, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION accumulate_validation_cost(UUID, BIGINT, BIGINT, DOUBLE PRECISION, TEXT) TO service_role;
