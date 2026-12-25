// Head atlas variant of luna_mei_2179/blocks.cpp. The new hairline replaces
// some skin with hair and vice versa. Transfer chroma only for interior MCUs
// so 4:2:0 interpolation cannot affect a single pixel outside the luma mask.
#include <cstdio>
#include <cstring>
#include <jpeglib.h>

int main(int argc, char** argv) {
    if (argc != 4) return 1;
    constexpr int side = 4096 / 8;
    static unsigned char mask[side][side];
    auto* file = std::fopen(argv[3], "rb");
    if (!file || std::fread(mask, 1, sizeof mask, file) != sizeof mask ||
        std::fgetc(file) != EOF) return 2;
    std::fclose(file);

    jpeg_error_mgr err{};
    jpeg_decompress_struct src[2]{};
    jvirt_barray_ptr* blocks[2];
    for (int i = 0; i < 2; ++i) {
        auto& s = src[i];
        file = std::fopen(argv[i+1], "rb");
        if (!file) return 3;
        s.err = jpeg_std_error(&err);
        jpeg_create_decompress(&s);
        jpeg_stdio_src(&s, file);
        jpeg_read_header(&s, TRUE);
        if (s.image_width != 4096 || s.image_height != 4096 ||
            s.num_components != 3 || s.jpeg_color_space != JCS_YCbCr) return 4;
        for (int c = 0; c < 3; ++c) {
            const int scale = c == 0 ? 2 : 1;
            if (s.comp_info[c].h_samp_factor != scale ||
                s.comp_info[c].v_samp_factor != scale) return 4;
        }
        blocks[i] = jpeg_read_coefficients(&s);
        std::fclose(file);
    }
    auto& a = src[0];
    auto& b = src[1];
    for (int c = 0; c < 3; ++c) {
        const auto& info = a.comp_info[c];
        if (std::memcmp(info.quant_table->quantval, b.comp_info[c].quant_table->quantval,
                        sizeof info.quant_table->quantval)) return 5;
        for (int y = 0; y < int(info.height_in_blocks); ++y) {
            auto dest = a.mem->access_virt_barray((j_common_ptr)&a, blocks[0][c], y, 1, TRUE)[0];
            auto source = b.mem->access_virt_barray((j_common_ptr)&b, blocks[1][c], y, 1, FALSE)[0];
            for (int x = 0; x < int(info.width_in_blocks); ++x) {
                bool edit = mask[y][x] == 1;
                if (c != 0) {
                    edit = true;
                    for (int j = 2*y-1; j <= 2*y+2; ++j)
                        for (int i = 2*x-1; i <= 2*x+2; ++i)
                            if (j < 0 || i < 0 || j >= side || i >= side || mask[j][i] != 1) edit = false;
                }
                if (edit) std::memcpy(dest[x], source[x], sizeof(JBLOCK));
            }
        }
    }
    jpeg_compress_struct out{};
    out.err = jpeg_std_error(&err);
    jpeg_create_compress(&out);
    jpeg_stdio_dest(&out, stdout);
    jpeg_copy_critical_parameters(&a, &out);
    out.optimize_coding = TRUE;
    jpeg_write_coefficients(&out, blocks[0]);
    jpeg_finish_compress(&out);
    jpeg_destroy_compress(&out);
    for (auto& s : src) jpeg_destroy_decompress(&s);
}
