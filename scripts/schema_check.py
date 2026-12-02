"""A small JSON Schema checker (standard library only) for the parts of draft 2020-12 that data/schema/ uses:
type (one or a list, with null), const, enum, required, properties, additionalProperties: false, items, minItems,
minimum, maximum, minLength, pattern, anyOf and $ref to #/$defs. The build runs every data/chains/{id}.json through it,
so a file that breaks the published schema fails the build (and CI) instead of reaching people's code."""
import re

TYPES = {'object': dict, 'array': list, 'string': str, 'boolean': bool, 'null': type(None)}


def _is(value, t):
    if t == 'integer':
        return isinstance(value, int) and not isinstance(value, bool)
    if t == 'number':
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    return isinstance(value, TYPES[t])


def errors(value, schema, root=None, at='$'):
    """Every way `value` breaks `schema`, as 'path: problem' lines; an empty list means it fits."""
    root = root or schema
    if '$ref' in schema:
        ref = schema['$ref']
        if not ref.startswith('#/'):
            raise ValueError(f'only local $ref is supported, got {ref}')
        target = root
        for part in ref[2:].split('/'):
            target = target[part]
        return errors(value, target, root, at)
    out = []
    if 'anyOf' in schema:
        if all(errors(value, s, root, at) for s in schema['anyOf']):
            out.append(f'{at}: matches none of the allowed forms')
    t = schema.get('type')
    if t is not None and not any(_is(value, x) for x in (t if isinstance(t, list) else [t])):
        return out + [f'{at}: expected {t}, got {type(value).__name__}']
    if 'const' in schema and value != schema['const']:
        out.append(f'{at}: must be {schema["const"]!r}')
    if 'enum' in schema and value not in schema['enum']:
        out.append(f'{at}: {value!r} is not one of {schema["enum"]}')
    if isinstance(value, str):
        if len(value) < schema.get('minLength', 0):
            out.append(f'{at}: shorter than {schema["minLength"]}')
        if 'pattern' in schema and not re.search(schema['pattern'], value):
            out.append(f'{at}: {value!r} does not match {schema["pattern"]}')
    if _is(value, 'number'):
        if 'minimum' in schema and value < schema['minimum']:
            out.append(f'{at}: below {schema["minimum"]}')
        if 'maximum' in schema and value > schema['maximum']:
            out.append(f'{at}: above {schema["maximum"]}')
    if isinstance(value, dict):
        props = schema.get('properties', {})
        out += [f'{at}: missing {k}' for k in schema.get('required', []) if k not in value]
        for k, v in value.items():
            if k in props:
                out += errors(v, props[k], root, f'{at}.{k}')
            elif schema.get('additionalProperties') is False:
                out.append(f'{at}: field {k} is not in the schema')
    if isinstance(value, list):
        if len(value) < schema.get('minItems', 0):
            out.append(f'{at}: fewer than {schema["minItems"]} items')
        if 'items' in schema:
            for i, v in enumerate(value):
                out += errors(v, schema['items'], root, f'{at}[{i}]')
    return out
