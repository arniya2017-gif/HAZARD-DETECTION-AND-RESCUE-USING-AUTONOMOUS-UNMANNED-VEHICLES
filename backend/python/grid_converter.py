import cv2
import json
import sys
import math

CELL_SIZE_METRES = 0.2


def output_error(message):
    print(json.dumps({"error": message}))


try:
    # Expected arguments:
    # python grid_converter.py image_path length_metres width_metres

    if len(sys.argv) < 4:
        output_error(
            "Missing physical dimensions. "
            "Expected image path, length in metres, and width in metres."
        )
        sys.exit(1)

    image_path = sys.argv[1]
    length_metres = float(sys.argv[2])
    width_metres = float(sys.argv[3])

    if length_metres <= 0 or width_metres <= 0:
        output_error("Length and width must be greater than zero.")
        sys.exit(1)

    # Physical dimensions must be multiples of 0.2 metres.
    rows_exact = length_metres / CELL_SIZE_METRES
    cols_exact = width_metres / CELL_SIZE_METRES

    rows = round(rows_exact)
    cols = round(cols_exact)

    if not math.isclose(rows_exact, rows, abs_tol=1e-6):
        output_error("Length must be a multiple of 0.2 metres.")
        sys.exit(1)

    if not math.isclose(cols_exact, cols, abs_tol=1e-6):
        output_error("Width must be a multiple of 0.2 metres.")
        sys.exit(1)

    # Prevent excessively large grids.
    if rows * cols > 100000:
        output_error("The requested grid is too large.")
        sys.exit(1)

    image = cv2.imread(image_path)

    if image is None:
        output_error("Image could not be loaded.")
        sys.exit(1)

    # Convert image to grayscale and reduce noise.
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    blur = cv2.GaussianBlur(gray, (5, 5), 0)

    # Dark areas are treated as obstacles; light areas as free space.
    _, thresh = cv2.threshold(
        blur,
        180,
        255,
        cv2.THRESH_BINARY
    )

    # Resize to the grid dimensions calculated from physical size.
    small = cv2.resize(
        thresh,
        (cols, rows),
        interpolation=cv2.INTER_AREA
    )

    grid = []

    for i in range(rows):
        row = []

        for j in range(cols):
            pixel = small[i][j]

            if pixel < 128:
                row.append(1)  # Obstacle
            else:
                row.append(0)  # Free space

        grid.append(row)

    print(json.dumps({
        "success": True,
        "grid": grid,
        "rows": rows,
        "cols": cols,
        "cellSizeMetres": CELL_SIZE_METRES,
        "lengthMetres": length_metres,
        "widthMetres": width_metres
    }))

except Exception as error:
    output_error(str(error))
    sys.exit(1)
