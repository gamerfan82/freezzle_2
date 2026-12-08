"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MaxCodePoints = MaxCodePoints;
const class_validator_1 = require("class-validator");
const code_points_1 = require("../utils/code-points");
function MaxCodePoints(max, validationOptions) {
    return (target, propertyName) => {
        (0, class_validator_1.registerDecorator)({
            name: 'maxCodePoints',
            target: target.constructor,
            propertyName: propertyName,
            constraints: [max],
            options: validationOptions,
            validator: {
                validate(value, args) {
                    if (typeof value !== 'string')
                        return false;
                    return (0, code_points_1.countCodePoints)(value) <= args.constraints[0];
                },
            },
        });
    };
}
//# sourceMappingURL=max-code-points.decorator.js.map